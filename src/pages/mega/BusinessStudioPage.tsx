import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  Monitor,
  QrCode,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import {
  calculateVenueReadinessScore,
  PARTNER_TYPES_11,
  parseAndValidateCatalogImport,
} from '../../services/catalogImportService';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type {
  CatalogImportRow,
  StorefrontCustomization,
  StorefrontSectionConfig,
} from '../../types/release03';

const SAMPLE_CSV = `name,category,businessUnitCode,durationMinutes,priceVnd,description
Lavender Aroma Therapy,Massage,BODY,75,580000,Soothing lavender oil massage
Cold Brew Orange Tonic,Beverage,BEV,5,65000,Chilled citrus espresso blend`;

const LAYOUT_PRESETS = [
  { id: 'CLASSIC', label: 'Classic Editorial', primary: '#10233F', accent: '#0066FF', note: 'Balanced header + services list' },
  { id: 'OCEAN', label: 'Coastal Wellness', primary: '#0F4C5C', accent: '#00B8A9', note: 'Calm spa & resort palette' },
  { id: 'TERRACOTTA', label: 'Bistro Warmth', primary: '#5A2A27', accent: '#D97706', note: 'Restaurant & café focus' },
  { id: 'OBSIDIAN', label: 'Luxury Minimal', primary: '#111827', accent: '#6366F1', note: 'Boutique & VIP brand tone' },
];

const MAX_LOGO_BYTES = 250 * 1024;

function buildDemoQrSvg(url: string): string {
  // Deterministic lightweight visual DEMO QR SVG (zero external deps, clearly labeled DEMO)
  const size = 21;
  const cell = 6;
  const pad = 12;
  let hash = 2166136261;
  for (let i = 0; i < url.length; i += 1) {
    hash ^= url.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
  const finderBit = (r: number, c: number) => {
    const lr = r < 7 ? r : r >= size - 7 ? r - (size - 7) : r;
    const lc = c < 7 ? c : c >= size - 7 ? c - (size - 7) : c;
    return lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
  };
  const rects: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let dark = false;
      if (isFinder(r, c)) {
        dark = finderBit(r, c);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        dark = (Math.abs(hash) % 10) < 5;
      }
      if (dark) {
        rects.push(`<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#10233F"/>`);
      }
    }
  }
  const dim = pad * 2 + size * cell;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim + 20}" width="${dim}" height="${dim + 20}"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects.join('')}<text x="${dim / 2}" y="${dim + 12}" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="700" fill="#475569">DEMO QR — NTRIP PRO</text></svg>`;
}

export default function BusinessStudioPage() {
  const { locale, money } = useI18n();
  const {
    ms,
    hydrate,
    saveStorefrontConfigV3,
    saveStudioSnapshotV4,
    restoreStudioSnapshotV4,
    saveStudioLogoV4,
    importCatalogBatchV3,
    rollbackImportBatchV3,
  } = useMultiServiceStore();

  const [selectedVenueId, setSelectedVenueId] = useState('msv-lotus');
  const [slug, setSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [promoBanner, setPromoBanner] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#10233F');
  const [accentColor, setAccentColor] = useState('#0066FF');
  const [sections, setSections] = useState<StorefrontSectionConfig[]>([]);
  const [draft, setDraft] = useState(false);
  const [published, setPublished] = useState(true);
  const [previewMode, setPreviewMode] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusOk, setStatusOk] = useState(true);

  // CSV / JSON Importer state
  const [format, setFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [rawImport, setRawImport] = useState(SAMPLE_CSV);
  const [previewRows, setPreviewRows] = useState<CatalogImportRow[]>([]);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const currentCfg: StorefrontCustomization | undefined = useMemo(
    () => ms?.release03?.storefrontConfigs.find((c) => c.venueId === selectedVenueId),
    [ms, selectedVenueId]
  );

  useEffect(() => {
    if (currentCfg) {
      setSlug(currentCfg.slug);
      setTagline(currentCfg.brandTagline);
      setPromoBanner(currentCfg.promoBanner ?? '');
      setPrimaryColor(currentCfg.primaryColor || '#10233F');
      setAccentColor(currentCfg.accentColor || '#0066FF');
      setSections([...currentCfg.sections].sort((a, b) => a.order - b.order));
      setDraft(currentCfg.draft);
      setPublished(currentCfg.published);
    }
  }, [currentCfg]);

  const readiness = useMemo(
    () => (ms ? calculateVenueReadinessScore(ms, selectedVenueId) : null),
    [ms, selectedVenueId]
  );

  const shareUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://ntrip-pro.vercel.app';
    return `${origin}/${locale}/storefront-360/${slug || selectedVenueId}`;
  }, [locale, slug, selectedVenueId]);

  const qrSvg = useMemo(() => buildDemoQrSvg(shareUrl), [shareUrl]);

  if (!ms) return <div className="p-6 text-sm text-slate-500">Loading NTrip Business Studio...</div>;

  const batches = (ms.release03?.importBatches ?? []).filter((b) => b.venueId === selectedVenueId);
  const snapshots = (ms.release04?.studioSnapshots ?? []).filter((s) => s.venueId === selectedVenueId);
  const logoDataUrl = ms.release04?.studioMediaDataUrls?.[selectedVenueId];

  const notify = (ok: boolean, text: string) => {
    setStatusOk(ok);
    setStatusMsg(text);
  };

  const handleSaveStudio = async () => {
    if (!currentCfg) return;
    const res = await saveStorefrontConfigV3({
      ...currentCfg,
      slug,
      brandTagline: tagline,
      promoBanner,
      primaryColor,
      accentColor,
      sections: sections.map((s, idx) => ({ ...s, order: idx })),
      draft,
      published,
    });
    notify(
      res.ok,
      res.ok
        ? `Saved storefront "${slug}" (${draft ? 'DRAFT' : published ? 'PUBLISHED' : 'UNPUBLISHED'}).`
        : res.error ?? 'Error'
    );
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify(false, 'Logo must be a valid image file (PNG, JPG, SVG, or WebP).');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      notify(false, `Logo exceeds 250 KB limit (${Math.round(file.size / 1024)} KB). Choose a smaller asset.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      const res = await saveStudioLogoV4(selectedVenueId, dataUrl);
      notify(res.ok, res.ok ? 'Brand logo saved locally in IndexedDB.' : res.error ?? 'Could not save logo.');
    };
    reader.readAsDataURL(file);
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sections.length) return;
    const next = [...sections];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    setSections(next.map((s, idx) => ({ ...s, order: idx })));
  };

  const toggleSection = (id: StorefrontSectionConfig['id']) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s)));
  };

  const handleDownloadQr = () => {
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ntrip-demo-qr-${slug || selectedVenueId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    notify(true, `Downloaded DEMO QR SVG for ${slug || selectedVenueId}.`);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify(true, `Copied URL: ${shareUrl}`);
    } catch {
      notify(true, `Shareable URL: ${shareUrl}`);
    }
  };

  const handlePreviewImport = () => {
    setImportError('');
    const parsed = parseAndValidateCatalogImport({
      rawContent: rawImport,
      format,
      venueId: selectedVenueId,
      existingServices: ms.services,
    });
    if (!parsed.ok) {
      setImportError(parsed.fatalError ?? 'Invalid import data');
      setPreviewRows([]);
      return;
    }
    setPreviewRows(parsed.rows);
    notify(
      true,
      `Preview ready: ${parsed.rows.length} row(s), ${parsed.errorCount} error(s), ${parsed.duplicateCount} duplicate(s).`
    );
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">NTrip Business Studio &amp; Onboarding V2</h1>
          <p className="text-xs text-slate-500">
            No-code storefront customization, unique slug enforcement, {PARTNER_TYPES_11.length} partner types, snapshots, DEMO QR, CSV/JSON import with rollback &amp; readiness score.
          </p>
        </div>
        <select
          value={selectedVenueId}
          onChange={(e) => setSelectedVenueId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
        >
          {ms.venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </div>

      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
        <strong>Local-Only Persistence Warning:</strong> Brand settings, uploaded logos (≤250 KB), snapshots, and catalog imports are persisted only in this browser&apos;s IndexedDB (DEMO mode). Export a backup snapshot before clearing browser storage.
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            statusOk
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Studio Config */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Storefront Customization</h2>
            <Link
              to={`/${locale}/storefront-360/${slug || selectedVenueId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0066FF]"
            >
              <Eye className="w-3.5 h-3.5" /> Public Preview
            </Link>
          </div>

          {/* Layout Profile Presets */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold">Layout &amp; Brand Profile</div>
            <div className="grid grid-cols-2 gap-2">
              {LAYOUT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(preset.primary);
                    setAccentColor(preset.accent);
                  }}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-left hover:border-[#0066FF] transition-colors text-xs"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: preset.primary }} />
                    <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: preset.accent }} />
                    <span>{preset.label}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{preset.note}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold">
              Primary Color
              <div className="mt-1 flex items-center gap-2">
                <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-9 h-8 rounded border border-slate-300 cursor-pointer" />
                <input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs font-mono-num" />
              </div>
            </label>
            <label className="block text-xs font-semibold">
              Accent Color
              <div className="mt-1 flex items-center gap-2">
                <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-9 h-8 rounded border border-slate-300 cursor-pointer" />
                <input value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs font-mono-num" />
              </div>
            </label>
          </div>

          <label className="block text-xs font-semibold">
            Unique Slug
            <input value={slug} onChange={(e) => setSlug(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs font-mono-num" />
          </label>
          <label className="block text-xs font-semibold">
            Brand Tagline
            <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
          </label>
          <label className="block text-xs font-semibold">
            Promo Banner
            <input value={promoBanner} onChange={(e) => setPromoBanner(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
          </label>

          {/* Logo Upload */}
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
            {logoDataUrl ? (
              <img src={logoDataUrl} alt="Venue logo" className="w-10 h-10 rounded-lg object-cover border border-slate-200" />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-500">
                <ImageIcon className="w-4 h-4" />
              </div>
            )}
            <div className="flex-1 min-w-[160px]">
              <div className="font-semibold">Brand Logo (max 250 KB)</div>
              <div className="text-[11px] text-slate-500">Stored locally as validated data URL</div>
            </div>
            <label className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold cursor-pointer hover:bg-slate-50">
              Upload Logo
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
          </div>

          {/* Section Visibility & Ordering */}
          <div className="space-y-2">
            <div className="text-xs font-semibold">Section Visibility &amp; Order</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                >
                  <label className="flex items-center gap-2 font-medium cursor-pointer">
                    <input type="checkbox" checked={sec.visible} onChange={() => toggleSection(sec.id)} />
                    <span>{sec.id}</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => moveSection(idx, -1)} disabled={idx === 0} className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30" aria-label={`Move ${sec.id} up`}>
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => moveSection(idx, 1)} disabled={idx === sections.length - 1} className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30" aria-label={`Move ${sec.id} down`}>
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs pt-1">
            <label className="flex items-center gap-2"><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} /> Save as Draft</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Published publicly</label>
          </div>
          {currentCfg && (
            <div className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5 space-y-1">
              <div><strong>Custom Domain Interface:</strong> {currentCfg.customDomainPlaceholder}</div>
              <div className="truncate"><strong>Embed Widget:</strong> <code>{currentCfg.embedWidgetCode}</code></div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveStudio()}
              className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
            >
              Save Studio Settings
            </button>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Share URL
            </button>
          </div>
        </section>

        {/* Right Column: Live Preview + QR + Snapshots + Readiness */}
        <div className="lg:col-span-5 space-y-4">
          {/* Desktop/Mobile Live Preview */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">Live Storefront Preview</h2>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewMode('DESKTOP')}
                  className={`px-2.5 py-1 inline-flex items-center gap-1 ${previewMode === 'DESKTOP' ? 'bg-[#10233F] text-white' : ''}`}
                >
                  <Monitor className="w-3 h-3" /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('MOBILE')}
                  className={`px-2.5 py-1 inline-flex items-center gap-1 ${previewMode === 'MOBILE' ? 'bg-[#10233F] text-white' : ''}`}
                >
                  <Smartphone className="w-3 h-3" /> Mobile
                </button>
              </div>
            </div>
            <div
              className={`mx-auto rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden transition-all ${
                previewMode === 'MOBILE' ? 'max-w-[260px]' : 'w-full'
              }`}
            >
              <div className="p-3 text-white space-y-1" style={{ backgroundColor: primaryColor }}>
                <div className="flex items-center gap-2">
                  {logoDataUrl && <img src={logoDataUrl} alt="" className="w-6 h-6 rounded object-cover bg-white" />}
                  <span className="font-bold text-xs truncate">{slug || selectedVenueId}</span>
                </div>
                <div className="text-[11px] opacity-90 truncate">{tagline || 'Your brand tagline'}</div>
                {promoBanner && (
                  <div className="text-[10px] font-semibold px-2 py-0.5 rounded inline-block mt-1" style={{ backgroundColor: accentColor }}>
                    {promoBanner}
                  </div>
                )}
              </div>
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 space-y-2">
                {(() => {
                  const v = ms.venues.find((x) => x.id === selectedVenueId);
                  const unitCount = ms.services.filter((s) => s.venueId === selectedVenueId && s.active).length;
                  return (
                    <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-300 border-b border-slate-200/70 dark:border-slate-700 pb-1.5">
                      <span>{v ? `${v.openTime}–${v.closeTime} · ${v.city}` : 'Hours N/A'}</span>
                      <span className="font-mono-num font-semibold">{unitCount} active service(s)</span>
                    </div>
                  );
                })()}
                <div className="flex flex-wrap gap-1">
                  {sections.filter((s) => s.visible).map((s) => (
                    <span key={s.id} className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      {s.id}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Downloadable DEMO QR */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-4">
            <div className="w-24 h-24 shrink-0 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center overflow-hidden">
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                alt={`DEMO QR code for ${slug || selectedVenueId}`}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="space-y-2 text-xs min-w-0">
              <div className="font-bold flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-[#0066FF]" /> Downloadable DEMO QR
              </div>
              <div className="text-[11px] text-slate-500 truncate">{shareUrl}</div>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10233F] text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Download SVG
              </button>
            </div>
          </section>

          {/* Snapshots */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h2 className="font-bold text-sm flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#0066FF]" /> Config Snapshots ({snapshots.length})
            </h2>
            <div className="flex gap-2">
              <input
                value={snapshotLabel}
                onChange={(e) => setSnapshotLabel(e.target.value)}
                placeholder="Snapshot label (e.g. Holiday theme)"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await saveStudioSnapshotV4(selectedVenueId, snapshotLabel.trim() || `Snapshot ${snapshots.length + 1}`);
                  setSnapshotLabel('');
                  notify(res.ok, res.ok ? 'Saved Studio configuration snapshot.' : res.error ?? 'Failed.');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold shrink-0"
              >
                Save Snapshot
              </button>
            </div>
            {snapshots.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                {snapshots.map((snap) => (
                  <div key={snap.id} className="flex items-center justify-between gap-2 p-2 rounded bg-slate-50 dark:bg-slate-800/50">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{snap.label}</div>
                      <div className="text-[10px] text-slate-500 font-mono-num">{snap.savedAt.slice(0, 19).replace('T', ' ')}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await restoreStudioSnapshotV4(snap.id);
                        notify(res.ok, res.ok ? `Restored "${snap.label}".` : res.error ?? 'Failed.');
                      }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 font-semibold shrink-0"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Readiness Score & Onboarding Guidance */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">Partner Readiness Score</h2>
              <span className="text-xl font-bold font-mono-num text-[#00B8A9]">{readiness?.score ?? 0}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" role="progressbar" aria-valuenow={readiness?.score ?? 0} aria-valuemin={0} aria-valuemax={100}>
              <div
                className="h-full bg-[#00B8A9] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, readiness?.score ?? 0))}%` }}
              />
            </div>
            <div className="space-y-1.5 text-xs">
              {readiness?.checks.map((c) => (
                <div key={c.label} className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50">
                  <span className={c.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}>
                    {c.passed ? '✓' : '○'} {c.label}
                  </span>
                  <span className="font-mono-num text-slate-500">+{c.points}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold">
              <Link to={`/${locale}/app/operations-command`} className="text-[#0066FF] hover:underline">
                Operations Center →
              </Link>
              <Link to={`/${locale}/app/multi-service/ops`} className="text-[#0066FF] hover:underline">
                Schedules &amp; Resources →
              </Link>
            </div>
          </section>
        </div>
      </div>

      {/* CSV / JSON Importer */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-[#0066FF]" /> Catalog Importer V2 (CSV / JSON)</h2>
          <select value={format} onChange={(e) => setFormat(e.target.value as 'CSV' | 'JSON')} className="rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-xs">
            <option value="CSV">CSV</option>
            <option value="JSON">JSON</option>
          </select>
        </div>
        <textarea
          value={rawImport}
          onChange={(e) => setRawImport(e.target.value)}
          rows={5}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono-num text-xs"
        />
        {importError && <div className="text-xs text-red-600">{importError}</div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handlePreviewImport} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
            Validate &amp; Preview
          </button>
          <button
            type="button"
            disabled={previewRows.length === 0}
            onClick={async () => {
              const res = await importCatalogBatchV3(selectedVenueId, format, previewRows);
              notify(true, `Imported ${res.importedCount} service(s). Batch: ${res.batchId}`);
              setPreviewRows([]);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" /> Confirm Import
          </button>
        </div>

        {previewRows.length > 0 && (
          <div className="overflow-x-auto text-xs border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr><th className="p-2">#</th><th className="p-2">Name</th><th className="p-2">Unit</th><th className="p-2">Price</th><th className="p-2">Status</th></tr>
              </thead>
              <tbody>
                {previewRows.map((r) => (
                  <tr key={r.rowIndex} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-2 font-mono-num">{r.rowIndex}</td>
                    <td className="p-2 font-semibold">{r.name}</td>
                    <td className="p-2">{r.businessUnitCode}</td>
                    <td className="p-2 font-mono-num">{money(r.priceVnd)}</td>
                    <td className="p-2">
                      {r.errors.length > 0 ? <span className="text-red-600">{r.errors.join(', ')}</span> : r.duplicateOfId ? <span className="text-amber-600">Duplicate (will skip)</span> : <span className="text-emerald-600">Valid</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {batches.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold">Import Batches (Non-Destructive Rollback)</div>
            {batches.map((b) => (
              <div key={b.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs">
                <span className="font-mono-num">{b.id} • {b.sourceFormat} • {b.importedServiceIds.length} item(s) • {b.rolledBack ? 'ROLLED_BACK' : 'ACTIVE'}</span>
                {!b.rolledBack && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await rollbackImportBatchV3(b.id);
                      notify(true, `Rolled back ${r.removedCount} imported service(s) safely.`);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 text-rose-700 font-semibold"
                  >
                    <RotateCcw className="w-3 h-3" /> Rollback
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
