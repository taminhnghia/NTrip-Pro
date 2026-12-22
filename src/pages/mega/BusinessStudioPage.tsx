import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Eye, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import {
  calculateVenueReadinessScore,
  PARTNER_TYPES_11,
  parseAndValidateCatalogImport,
} from '../../services/catalogImportService';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { CatalogImportRow, StorefrontCustomization } from '../../types/release03';

const SAMPLE_CSV = `name,category,businessUnitCode,durationMinutes,priceVnd,description
Lavender Aroma Therapy,Massage,BODY,75,580000,Soothing lavender oil massage
Cold Brew Orange Tonic,Beverage,BEV,5,65000,Chilled citrus espresso blend`;

export default function BusinessStudioPage() {
  const { locale, money } = useI18n();
  const {
    ms,
    hydrate,
    saveStorefrontConfigV3,
    importCatalogBatchV3,
    rollbackImportBatchV3,
  } = useMultiServiceStore();

  const [selectedVenueId, setSelectedVenueId] = useState('msv-lotus');
  const [slug, setSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [promoBanner, setPromoBanner] = useState('');
  const [draft, setDraft] = useState(false);
  const [published, setPublished] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');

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
      setDraft(currentCfg.draft);
      setPublished(currentCfg.published);
    }
  }, [currentCfg]);

  const readiness = useMemo(
    () => (ms ? calculateVenueReadinessScore(ms, selectedVenueId) : null),
    [ms, selectedVenueId]
  );

  if (!ms) return <div className="p-6 text-sm text-slate-500">Loading NTrip Business Studio...</div>;

  const batches = (ms.release03?.importBatches ?? []).filter((b) => b.venueId === selectedVenueId);

  const handleSaveStudio = async () => {
    if (!currentCfg) return;
    const res = await saveStorefrontConfigV3({
      ...currentCfg,
      slug,
      brandTagline: tagline,
      promoBanner,
      draft,
      published,
    });
    setStatusMsg(res.ok ? `Saved storefront "${slug}" (${draft ? 'DRAFT' : published ? 'PUBLISHED' : 'UNPUBLISHED'}).` : res.error ?? 'Error');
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
    setStatusMsg(`Preview ready: ${parsed.rows.length} row(s), ${parsed.errorCount} error(s), ${parsed.duplicateCount} duplicate(s).`);
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">NTrip Business Studio &amp; Onboarding V2</h1>
          <p className="text-xs text-slate-500">
            No-code storefront customization, unique slug enforcement, {PARTNER_TYPES_11.length} partner types, CSV/JSON import with rollback &amp; readiness score.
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

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Studio Config */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Storefront Customization</h2>
            <Link
              to={`/${locale}/storefront-360/${slug || selectedVenueId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0066FF]"
            >
              <Eye className="w-3.5 h-3.5" /> Public Preview
            </Link>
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
          <button
            type="button"
            onClick={() => void handleSaveStudio()}
            className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-[#0052CC]"
          >
            Save Studio Settings
          </button>
        </section>

        {/* Readiness Score */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Partner Readiness Score</h2>
            <span className="text-xl font-bold font-mono-num text-[#00B8A9]">{readiness?.score ?? 0}%</span>
          </div>
          <div className="space-y-2 text-xs">
            {readiness?.checks.map((c) => (
              <div key={c.label} className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50">
                <span>{c.passed ? '✓' : '○'} {c.label}</span>
                <span className="font-mono-num text-slate-500">+{c.points}</span>
              </div>
            ))}
          </div>
        </section>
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
              setStatusMsg(`Imported ${res.importedCount} service(s). Batch: ${res.batchId}`);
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
                      setStatusMsg(`Rolled back ${r.removedCount} imported service(s) safely.`);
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
