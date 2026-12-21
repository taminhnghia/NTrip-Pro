import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ExternalLink, Monitor, Smartphone } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { resolveStorefrontTheme, STOREFRONT_THEME_PRESETS } from '../../config/storefrontThemes';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { StorefrontBlock, StorefrontThemeId } from '../../types/v13';

export function WebsiteBuilderPage() {
  const { locale } = useI18n();
  const { db, pushToast } = useAppStore();
  const { saveVenueStorefrontConfig } = useMarketplaceStore();
  const v13 = db?.marketplace?.v13;

  const [selectedVenueId, setSelectedVenueId] = useState(v13?.venues[0]?.id ?? 'venue-roar-farm');
  const venue = v13?.venues.find((v) => v.id === selectedVenueId) ?? v13?.venues[0];

  const [themeId, setThemeId] = useState<StorefrontThemeId>(venue?.themeId ?? 'T02_PINE');
  const [primaryColor, setPrimaryColor] = useState(venue?.primaryColor ?? '#1F4D36');
  const [accentColor, setAccentColor] = useState(venue?.accentColor ?? '#C26D27');
  const [blocks, setBlocks] = useState<StorefrontBlock[]>(venue?.blocks ?? []);
  const [previewDevice, setPreviewDevice] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');

  if (!v13 || !venue) return null;

  const activeTheme = resolveStorefrontTheme(themeId);

  const handleSelectVenue = (id: string) => {
    const next = v13.venues.find((v) => v.id === id);
    if (!next) return;
    setSelectedVenueId(next.id);
    setThemeId(next.themeId);
    setPrimaryColor(next.primaryColor);
    setAccentColor(next.accentColor);
    setBlocks(next.blocks);
  };

  const handleSelectTheme = (id: StorefrontThemeId) => {
    const preset = STOREFRONT_THEME_PRESETS.find((t) => t.id === id || t.legacyId === id);
    setThemeId(id);
    if (preset) {
      setPrimaryColor(preset.primaryHex);
      setAccentColor(preset.accentHex);
    }
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= blocks.length) return;
    const copy = [...blocks];
    [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
    setBlocks(copy.map((b, i) => ({ ...b, order: i + 1 })));
  };

  const toggleBlock = (id: string) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)));
  };

  const handleSave = (published: boolean) => {
    const res = saveVenueStorefrontConfig({
      venueId: venue.id,
      themeId,
      primaryColor,
      accentColor,
      blocks,
      published,
    });
    pushToast('success', res.message);
  };

  const enabledBlocks = blocks.filter((b) => b.enabled).sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Website Builder (${STOREFRONT_THEME_PRESETS.length} Themes · 30 Blocks)`}
        subtitle={`Đang cấu hình storefront động cho: ${venue.name}`}
        actions={
          <Link
            to={`/${locale}/p/${venue.slug}`}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Xem trang khách hàng <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Chọn Tổ hợp (Venue)</label>
            <select
              value={venue.id}
              onChange={(e) => handleSelectVenue(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium"
            >
              {v13.venues.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.city})</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              {STOREFRONT_THEME_PRESETS.length} Theme Presets
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {STOREFRONT_THEME_PRESETS.map((th) => {
                const isSelected = activeTheme.id === th.id;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => handleSelectTheme(th.id as StorefrontThemeId)}
                    className={`p-2 rounded-xl border text-left text-xs transition-colors ${
                      isSelected ? 'border-[#0066FF] bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: th.primaryHex }} />
                      <span className="font-semibold truncate">{th.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">{th.layoutFamily}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Màu chính</label>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-full h-9 rounded-lg border border-slate-200 p-0.5" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Màu nhấn (CTA)</label>
              <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-full h-9 rounded-lg border border-slate-200 p-0.5" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-600">30 Storefront Blocks ({enabledBlocks.length}/30 đang bật)</label>
            </div>
            <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {blocks.map((b, idx) => (
                <div key={b.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                    <input type="checkbox" checked={b.enabled} onChange={() => toggleBlock(b.id)} />
                    <span className="font-mono text-[10px] text-slate-400">{b.code}</span>
                    <span className="truncate font-medium">{b.label}</span>
                  </label>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button type="button" onClick={() => moveBlock(idx, -1)} className="p-1 text-slate-400 hover:text-slate-900" aria-label="Lên"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveBlock(idx, 1)} className="p-1 text-slate-400 hover:text-slate-900" aria-label="Xuống"><ArrowDown className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={() => handleSave(false)} className="flex-1 h-10 rounded-lg border border-slate-300 text-xs font-semibold">
              Lưu nháp
            </button>
            <button type="button" onClick={() => handleSave(true)} className="flex-1 h-10 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold">
              Xuất bản Storefront
            </button>
          </div>
        </div>

        {/* Live Preview */}
        <div className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Xem trước trực tiếp · {activeTheme.name} ({activeTheme.fontHint})</span>
            <div className="flex gap-1">
              <button type="button" onClick={() => setPreviewDevice('DESKTOP')} className={`p-1.5 rounded ${previewDevice === 'DESKTOP' ? 'bg-white shadow text-[#0066FF]' : 'text-slate-500'}`}><Monitor className="w-4 h-4" /></button>
              <button type="button" onClick={() => setPreviewDevice('MOBILE')} className={`p-1.5 rounded ${previewDevice === 'MOBILE' ? 'bg-white shadow text-[#0066FF]' : 'text-slate-500'}`}><Smartphone className="w-4 h-4" /></button>
            </div>
          </div>

          <div className={`mx-auto rounded-xl overflow-hidden border border-slate-200 shadow-lg transition-all ${activeTheme.bgClass} ${previewDevice === 'MOBILE' ? 'max-w-[360px]' : 'w-full'}`}>
            <div className="h-11 px-4 flex items-center justify-between border-b border-slate-200/70 bg-white">
              <div className="font-bold text-xs truncate" style={{ color: primaryColor }}>{venue.name}</div>
              <span className="text-[10px] font-semibold px-2.5 py-1 rounded text-white shrink-0" style={{ backgroundColor: accentColor }}>Đặt trực tiếp</span>
            </div>
            <div className="relative h-44 bg-slate-900 flex items-end p-5">
              <img src={venue.coverImage} alt="Preview" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover opacity-75" />
              <div className="relative text-white">
                <div className="text-lg font-bold">{venue.name}</div>
                <div className="text-[11px] text-slate-200">{venue.city} · v{venue.version}</div>
              </div>
            </div>
            <div className="p-4 space-y-2">
              {enabledBlocks.slice(0, 8).map((b) => (
                <div key={b.id} className="p-2.5 rounded-lg bg-white border border-slate-200/80 flex items-center justify-between text-xs">
                  <span className="font-medium">{b.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">{b.code}</span>
                </div>
              ))}
              {enabledBlocks.length > 8 && (
                <div className="text-center text-[11px] text-slate-500 py-1">+{enabledBlocks.length - 8} block đang bật khác</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
