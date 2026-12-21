import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Languages, ShieldCheck, Users } from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { mapProductTypeToMediaCategory } from '../../config/mediaRegistry';
import type { StorefrontThemePreset } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import { resolveProductRoute } from '../../services/marketplaceRouteService';
import { getWorkshopCapacityBreakdown } from '../../services/workshopBookingService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { ProductMaster, ServiceUnit, Venue, WorkshopSessionRecord } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';

export function WorkshopStorefront({
  venue,
  unit,
  products,
  sessions,
  theme,
}: {
  venue: Venue;
  unit: ServiceUnit;
  products: ProductMaster[];
  sessions: WorkshopSessionRecord[];
  theme: StorefrontThemePreset;
}) {
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { holdWorkshopInCart } = useMarketplaceStore();
  const holds = db?.marketplace?.v13?.workshopHolds ?? [];

  const [participants, setParticipants] = useState(2);
  const [guestName, setGuestName] = useState('');

  const handleHoldSession = (session: WorkshopSessionRecord) => {
    const cap = getWorkshopCapacityBreakdown(session, holds);
    if (participants > cap.availableCount) {
      pushToast('error', `Buổi học chỉ còn ${cap.availableCount}/${cap.totalCapacity} chỗ trống.`);
      return;
    }
    const labelName = guestName.trim() || 'Khách đặt trực tuyến';
    const res = holdWorkshopInCart({
      sessionId: session.id,
      participants,
      customerName: labelName,
    });
    // Strictly report real result — NEVER show success when hold/cart failed!
    if (res.ok) {
      pushToast('success', res.message);
    } else {
      pushToast('error', res.message);
    }
  };

  return (
    <div className="space-y-10">
      <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        Chỗ workshop chỉ bị giữ tạm 10 phút khi thêm vào giỏ hàng; chỉ trừ suất chính thức sau khi xác nhận thanh toán.
      </div>

      {/* Offerings Overview */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
          <div>
            <h2 className={`text-2xl ${theme.fontHeadingClass}`}>Chương trình & Trải nghiệm ({products.length})</h2>
            <p className={`text-xs mt-1 ${theme.mutedClass}`}>Đầy đủ nguyên liệu thực hành, hướng dẫn bởi nghệ nhân bản địa.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Tên người đăng ký"
              className={`h-9 px-3 border bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
            />
            <label className="inline-flex items-center gap-1.5 font-semibold">
              <Users className="w-4 h-4" />
              <input
                type="number"
                min={1}
                max={20}
                value={participants}
                onChange={(e) => setParticipants(Math.max(1, Number(e.target.value)))}
                className={`w-16 h-9 px-2 border text-center tabular-nums bg-transparent ${theme.borderClass} ${theme.buttonRadiusClass}`}
              />
              khách
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {products.map((prod) => {
            const detailHref = resolveProductRoute({ locale, venueSlug: venue.slug, serviceUnitSlug: unit.slug, product: prod });
            return (
              <Link
                key={prod.id}
                to={detailHref}
                className={`overflow-hidden border flex flex-col hover:border-current transition-colors ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}
              >
                <div className="aspect-[4/3] bg-slate-900 overflow-hidden">
                  <SafeImage
                    src={prod.imageUrl}
                    alt={prod.name}
                    category={mapProductTypeToMediaCategory('WORKSHOP', prod.name)}
                    seedKey={prod.id}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className="font-bold text-sm">{prod.localizedName[locale] ?? prod.name}</div>
                  <p className={`text-xs mt-1 line-clamp-2 ${theme.mutedClass}`}>{prod.description}</p>
                  <div className="mt-auto pt-3 font-bold text-base tabular-nums" style={{ color: venue.primaryColor }}>
                    {formatCurrency(prod.retailPriceVnd, currency)} / khách
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Upcoming Sessions with Live Capacity Breakdown */}
      <section>
        <h2 className={`text-2xl mb-4 ${theme.fontHeadingClass}`}>Lịch buổi học sắp tới ({sessions.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((s) => {
            const cap = getWorkshopCapacityBreakdown(s, holds);
            return (
              <div key={s.id} className={`p-5 border flex flex-col gap-3 ${theme.surfaceClass} ${theme.borderClass} ${theme.cardRadiusClass}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-base">{s.title}</h3>
                    <div className={`text-xs mt-1 ${theme.mutedClass}`}>
                      Nghệ nhân: {s.artisanName} · Trình độ: {s.skillLevel}
                    </div>
                  </div>
                  <div className="text-right text-[11px] tabular-nums shrink-0">
                    <div className={`font-bold ${cap.availableCount > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {cap.availableCount > 0 ? `Còn ${cap.availableCount}/${cap.totalCapacity} chỗ` : 'Hết chỗ'}
                    </div>
                    <div className={theme.mutedClass}>
                      Xác nhận: {cap.confirmedCount} · Giữ tạm: {cap.activeHeldCount}
                    </div>
                  </div>
                </div>

                <div className={`flex flex-wrap gap-4 text-xs ${theme.mutedClass}`}>
                  <span className="inline-flex items-center gap-1 font-mono"><Calendar className="w-3.5 h-3.5" /> {s.date}</span>
                  <span className="inline-flex items-center gap-1 font-mono"><Clock className="w-3.5 h-3.5" /> {s.startTime}–{s.endTime}</span>
                  <span className="inline-flex items-center gap-1"><Languages className="w-3.5 h-3.5" /> {s.languages.join(', ')}</span>
                </div>

                <div className={`text-xs ${theme.mutedClass}`}>
                  Bao gồm: {s.materialsIncluded.join(' · ')}
                </div>

                <div className={`mt-auto pt-3 border-t flex items-center justify-between gap-3 ${theme.borderClass}`}>
                  <div>
                    <div className="text-[11px] opacity-70">{participants} học viên</div>
                    <div className="font-bold text-lg tabular-nums">
                      {formatCurrency(s.priceVnd * participants, currency)}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/${locale}/request-quote`}
                      className={`px-3 py-2 border text-xs font-semibold ${theme.borderClass} ${theme.buttonRadiusClass}`}
                    >
                      Báo giá đoàn
                    </Link>
                    <button
                      type="button"
                      disabled={cap.availableCount < participants || cap.availableCount === 0}
                      onClick={() => handleHoldSession(s)}
                      className={`px-4 py-2 text-white text-xs font-semibold disabled:opacity-40 ${theme.buttonRadiusClass}`}
                      style={{ backgroundColor: venue.primaryColor }}
                    >
                      Giữ chỗ & Thêm giỏ
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
