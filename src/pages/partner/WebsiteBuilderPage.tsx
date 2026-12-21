import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Monitor, Smartphone } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { PartnerWebsite, WebsiteThemeCode } from '../../types/marketplace';

export function WebsiteBuilderPage() {
  const { locale } = useI18n();
  const { db, pushToast } = useAppStore();
  const { activePartnerId, savePartnerWebsite } = useMarketplaceStore();
  const mkt = db?.marketplace;

  const partner = mkt?.partners.find((p) => p.id === activePartnerId) ?? mkt?.partners[0];
  const existing = mkt?.partnerWebsites.find((w) => w.partnerId === partner?.id);

  const [brandName, setBrandName] = useState(existing?.brandName ?? partner?.name ?? 'Central Boutique Hotel');
  const [tagline, setTagline] = useState(existing?.tagline ?? 'Nghỉ dưỡng tinh tế ngay trung tâm thành phố');
  const [theme, setTheme] = useState<WebsiteThemeCode>(existing?.theme ?? 'THEME01_LUXURY_HOTEL');
  const [primaryColor, setPrimaryColor] = useState(existing?.primaryColor ?? '#10233F');
  const [accentColor, setAccentColor] = useState(existing?.accentColor ?? '#0066FF');
  const [previewDevice, setPreviewDevice] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');

  if (!mkt || !partner) return null;

  const handleSave = (published: boolean) => {
    const payload: PartnerWebsite = {
      id: existing?.id ?? `web-${partner.id}`,
      partnerId: partner.id,
      slug: partner.slug,
      theme,
      brandName,
      tagline,
      primaryColor,
      accentColor,
      heroImage: existing?.heroImage ?? partner.coverImage,
      contactEmail: partner.email,
      contactPhone: partner.phone,
      address: partner.address,
      published,
      sections: existing?.sections ?? [
        { id: 'sec-hero', type: 'HERO', title: brandName, enabled: true, order: 1 },
        { id: 'sec-list', type: 'FEATURED_LISTINGS', title: 'Dịch vụ nổi bật', enabled: true, order: 2 },
        { id: 'sec-book', type: 'BOOKING_BAR', title: 'Đặt trực tiếp 0% phí', enabled: true, order: 3 },
      ],
      updatedAt: new Date().toISOString(),
    };
    const res = savePartnerWebsite(payload);
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trình tạo Website đối tác (0% hoa hồng sàn)"
        subtitle={`Đang cấu hình cho: ${partner.name}`}
        actions={
          <Link
            to={`/${locale}/p/${partner.slug}`}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Xem trang thật <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Bộ giao diện (Theme)</label>
            <select value={theme} onChange={(e) => setTheme(e.target.value as WebsiteThemeCode)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              <option value="THEME01_LUXURY_HOTEL">THEME01 – Khách sạn cao cấp</option>
              <option value="THEME02_NATURE_HOMESTAY">THEME02 – Homestay thiên nhiên</option>
              <option value="THEME03_URBAN_SERVICES">THEME03 – Dịch vụ du lịch đô thị</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tên thương hiệu hiển thị</label>
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Khẩu hiệu (Tagline)</label>
            <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Màu chính</label>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 p-1" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Màu nhấn (CTA)</label>
              <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 p-1" />
            </div>
          </div>
          <div className="pt-2 flex gap-2">
            <button type="button" onClick={() => handleSave(false)} className="flex-1 h-10 rounded-lg border border-slate-300 text-xs font-semibold">
              Lưu nháp
            </button>
            <button type="button" onClick={() => handleSave(true)} className="flex-1 h-10 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold">
              Xuất bản Demo
            </button>
          </div>
        </div>

        {/* Live Preview */}
        <div className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Xem trước trực tiếp</span>
            <div className="flex gap-1">
              <button type="button" onClick={() => setPreviewDevice('DESKTOP')} className={`p-1.5 rounded ${previewDevice === 'DESKTOP' ? 'bg-white shadow text-[#0066FF]' : 'text-slate-500'}`}><Monitor className="w-4 h-4" /></button>
              <button type="button" onClick={() => setPreviewDevice('MOBILE')} className={`p-1.5 rounded ${previewDevice === 'MOBILE' ? 'bg-white shadow text-[#0066FF]' : 'text-slate-500'}`}><Smartphone className="w-4 h-4" /></button>
            </div>
          </div>
          <div className={`mx-auto bg-white rounded-xl overflow-hidden border border-slate-200 shadow-lg transition-all ${previewDevice === 'MOBILE' ? 'max-w-[340px]' : 'w-full'}`}>
            <div className="h-11 px-4 flex items-center justify-between border-b border-slate-100">
              <div className="font-bold text-xs" style={{ color: primaryColor }}>{brandName}</div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded text-white" style={{ backgroundColor: accentColor }}>Đặt trực tiếp</span>
            </div>
            <div className="relative h-48 bg-slate-900 flex items-end p-5">
              <img src={existing?.heroImage ?? partner.coverImage} alt="Preview" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover opacity-70" />
              <div className="relative text-white">
                <div className="text-xl font-bold">{brandName}</div>
                <div className="text-xs text-slate-200 mt-1">{tagline}</div>
              </div>
            </div>
            <div className="p-4 text-xs text-slate-500">
              Giao diện: <strong>{theme}</strong> · Chỉ hiển thị dịch vụ của <strong>{partner.name}</strong> · Hoa hồng sàn mặc định <strong>0%</strong>.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
