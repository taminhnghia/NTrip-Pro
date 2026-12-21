import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, MapPin, Phone, Mail, ShieldCheck } from 'lucide-react';
import { APP_CONFIG } from '../../config/app';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { formatCurrency } from '../../utils/currency';
import { addDaysIso, todayIso } from '../../utils/date';

export function PartnerWebsitePage() {
  const { partnerSlug } = useParams<{ partnerSlug: string }>();
  const { locale, t } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const { placeDirectPartnerBooking } = useMarketplaceStore();
  const mkt = db?.marketplace;

  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [startDate, setStartDate] = useState(addDaysIso(todayIso(), 2));
  const [endDate, setEndDate] = useState(addDaysIso(todayIso(), 4));
  const [customerName, setCustomerName] = useState('Nguyễn Minh Anh');
  const [customerEmail, setCustomerEmail] = useState('minhanh@demo.ntrippro.vn');
  const [customerPhone, setCustomerPhone] = useState('0909555666');
  const [confirmedMsg, setConfirmedMsg] = useState<string | null>(null);

  if (!mkt) return null;

  const partner =
    mkt.partners.find((p) => p.slug === partnerSlug) ??
    mkt.partners.find((p) => mkt.partnerWebsites.some((w) => w.partnerId === p.id)) ??
    mkt.partners[0];
  const website = mkt.partnerWebsites.find((w) => w.partnerId === partner.id);
  // STRICT PARTNER ISOLATION: Show ONLY this partner's published listings!
  const ownListings = mkt.listings.filter((l) => l.partnerId === partner.id && l.status === 'PUBLISHED');
  const activeListing = ownListings.find((l) => l.id === selectedListingId) ?? ownListings[0];

  const primary = website?.primaryColor ?? '#10233F';
  const accent = website?.accentColor ?? '#0066FF';
  const themeClass =
    website?.theme === 'THEME02_NATURE_HOMESTAY'
      ? 'bg-[#FAF9F6] text-stone-900'
      : website?.theme === 'THEME03_URBAN_SERVICES'
      ? 'bg-slate-50 text-slate-900'
      : 'bg-white text-slate-900';

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeListing) return;
    const res = placeDirectPartnerBooking({
      listingId: activeListing.id,
      startDate,
      endDate,
      quantity: 1,
      adults: 2,
      children: 0,
      customerName,
      customerEmail,
      customerPhone,
      bookingSource: 'PARTNER_DIRECT_WEBSITE',
    });
    if (res.ok) {
      setConfirmedMsg(res.message);
      pushToast('success', res.message);
    } else {
      pushToast('error', res.message);
    }
  };

  return (
    <div className={`min-h-screen ${themeClass}`}>
      {/* Brand Header */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: primary }}>
              {partner.name.slice(0, 1)}
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">{website?.brandName ?? partner.name}</div>
              <div className="text-[11px] text-slate-500">{t('mkt_direct_zero_fee')}</div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <a href="#services" className="hover:underline">Dịch vụ</a>
            <a href="#booking" className="hover:underline">Đặt trực tiếp</a>
            <Link to={`/${locale}`} className="text-slate-500 hover:text-slate-900">Marketplace</Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative h-[380px] sm:h-[440px] flex items-end overflow-hidden bg-slate-900">
        <img
          src={website?.heroImage ?? partner.coverImage}
          alt={partner.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
        <div className="relative max-w-6xl mx-auto w-full px-4 pb-12 text-white">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-200 mb-2">
            Website chính thức của đối tác · {partner.city}
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">{website?.brandName ?? partner.name}</h1>
          <p className="mt-3 text-base text-slate-200 max-w-xl">{website?.tagline ?? partner.description}</p>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 py-12 space-y-16">
        {/* Partner Listings — STRICTLY ISOLATED */}
        <section id="services">
          <h2 className="text-2xl font-bold mb-6">Dịch vụ của {partner.name} ({ownListings.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ownListings.map((l) => (
              <div key={l.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                <img src={l.imageUrl} alt={l.title} referrerPolicy="no-referrer" className="w-full aspect-[4/3] object-cover" />
                <div className="p-4 flex-1 flex flex-col">
                  <div className="font-semibold text-sm">{l.title}</div>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{l.description}</p>
                  <div className="mt-auto pt-4 flex items-center justify-between">
                    <span className="font-bold text-base tabular-nums">{formatCurrency(l.priceVnd, currency)}</span>
                    <a
                      href="#booking"
                      onClick={() => setSelectedListingId(l.id)}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: accent }}
                    >
                      Chọn đặt trực tiếp →
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Direct Booking Form (0% Default Marketplace Commission) */}
        <section id="booking" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-2xl font-bold">Đặt trực tiếp với {partner.name}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Đơn đặt qua website này được gắn nguồn <span className="font-mono text-xs">PARTNER_DIRECT_WEBSITE</span> với mức hoa hồng sàn mặc định <strong>0%</strong>, đồng bộ thẳng về lịch phòng PMS và hộp thư của đối tác.
            </p>
            <div className="space-y-2 text-sm text-slate-700 pt-2">
              <div className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Giá gốc trực tiếp từ đối tác</div>
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> Xác nhận tức thì (Demo)</div>
              <div className="flex items-center gap-2"><MapPin className="w-4 h-4 text-slate-500" /> {website?.address ?? partner.address}</div>
              <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-slate-500" /> {website?.contactPhone ?? partner.phone}</div>
              <div className="flex items-center gap-2"><Mail className="w-4 h-4 text-slate-500" /> {website?.contactEmail ?? partner.email}</div>
            </div>
          </div>

          <form onSubmit={handleBook} className="lg:col-span-6 p-6 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-4">
            {confirmedMsg ? (
              <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-sm space-y-2">
                <div className="font-bold">Đặt trực tiếp thành công!</div>
                <div>{confirmedMsg}</div>
                <button type="button" onClick={() => setConfirmedMsg(null)} className="text-xs font-semibold underline">
                  Đặt thêm đơn khác
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Dịch vụ</label>
                  <select value={activeListing?.id ?? ''} onChange={(e) => setSelectedListingId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm">
                    {ownListings.map((l) => <option key={l.id} value={l.id}>{l.title} ({formatCurrency(l.priceVnd, currency)})</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày nhận</label>
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày trả</label>
                    <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" />
                  </div>
                </div>
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Họ tên khách" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <input required type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="Email" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" />
                  <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Số điện thoại" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" />
                </div>
                <button type="submit" className="w-full h-11 rounded-xl text-white text-sm font-semibold" style={{ backgroundColor: accent }}>
                  Xác nhận đặt trực tiếp (0% hoa hồng sàn)
                </button>
              </>
            )}
          </form>
        </section>
      </main>

      <footer className="py-8 text-center text-xs text-slate-500 border-t border-slate-200">
        Powered by <Link to={`/${locale}/business`} className="font-semibold text-slate-700 hover:underline">NTrip Pro</Link> v{APP_CONFIG.version} · {website?.theme}
      </footer>
    </div>
  );
}
