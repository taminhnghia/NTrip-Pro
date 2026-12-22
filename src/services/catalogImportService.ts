import type { BusinessUnit, MultiServiceDatabase, UniversalService } from '../types/multiService';
import type { CatalogImportBatch, CatalogImportRow, PartnerType11 } from '../types/release03';
import { createStableId } from '../utils/timezone';

export const PARTNER_TYPES_11: Array<{ code: PartnerType11; label: string; defaultTemplates: string[] }> = [
  { code: 'HOTEL_RESORT', label: 'Hotel / Resort', defaultTemplates: ['HOTELS', 'RESORTS', 'SPA_WELLNESS'] },
  { code: 'HOMESTAY_VILLA', label: 'Homestay / Villa', defaultTemplates: ['HOMESTAYS', 'CAMPING_GLAMPING'] },
  { code: 'RESTAURANT_CAFE', label: 'Restaurant / Café / Bakery', defaultTemplates: ['RESTAURANTS', 'COFFEE_SHOPS', 'BAKERIES'] },
  { code: 'SPA_BEAUTY', label: 'Spa / Beauty / Hair / Nail', defaultTemplates: ['SPA_WELLNESS', 'BEAUTY_CENTERS', 'HAIR_SALONS', 'NAIL_SALONS'] },
  { code: 'VEHICLE_RENTAL', label: 'Vehicle Rental Fleet', defaultTemplates: ['VEHICLE_RENTAL'] },
  { code: 'EQUIPMENT_RENTAL', label: 'Equipment & Gear Rental', defaultTemplates: ['EQUIPMENT_RENTAL', 'CAMPING_GLAMPING'] },
  { code: 'TOUR_OPERATOR', label: 'Tour Operator / Travel Agency', defaultTemplates: ['TOUR_OPERATORS', 'TRAVEL_AGENCIES', 'ATTRACTION_TICKETING'] },
  { code: 'WORKSHOP_STUDIO', label: 'Workshop / Photography Studio', defaultTemplates: ['WORKSHOPS', 'PHOTOGRAPHY_STUDIOS'] },
  { code: 'SPORTS_FITNESS', label: 'Sports / Fitness / Yoga', defaultTemplates: ['SPORTS_CENTERS', 'FITNESS_YOGA'] },
  { code: 'EVENT_ENTERTAINMENT', label: 'Events / Karaoke / Entertainment', defaultTemplates: ['EVENT_VENUES', 'KARAOKE', 'ENTERTAINMENT_CENTERS'] },
  { code: 'LOCAL_RETAIL', label: 'Local Retail & Personal Services', defaultTemplates: ['LOCAL_RETAIL', 'LOCAL_PERSONAL_SERVICES'] },
];

export interface ColumnMapping {
  name: string;
  category: string;
  businessUnitCode: string;
  durationMinutes: string;
  priceVnd: string;
  description?: string;
}

const DEFAULT_MAPPING: ColumnMapping = {
  name: 'name',
  category: 'category',
  businessUnitCode: 'businessUnitCode',
  durationMinutes: 'durationMinutes',
  priceVnd: 'priceVnd',
  description: 'description',
};

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseAndValidateCatalogImport(params: {
  rawContent: string;
  format: 'CSV' | 'JSON';
  venueId: string;
  existingServices: UniversalService[];
  mapping?: Partial<ColumnMapping>;
}): { ok: boolean; rows: CatalogImportRow[]; errorCount: number; duplicateCount: number; fatalError?: string } {
  const map: ColumnMapping = { ...DEFAULT_MAPPING, ...params.mapping };
  let rawObjects: Array<Record<string, unknown>> = [];

  try {
    if (params.format === 'JSON') {
      const parsed = JSON.parse(params.rawContent);
      if (!Array.isArray(parsed)) {
        return { ok: false, rows: [], errorCount: 1, duplicateCount: 0, fatalError: 'JSON payload must be an array of service objects.' };
      }
      rawObjects = parsed as Array<Record<string, unknown>>;
    } else {
      const lines = params.rawContent
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        return { ok: false, rows: [], errorCount: 1, duplicateCount: 0, fatalError: 'CSV must contain a header row and at least one data row.' };
      }
      const headers = parseCsvLine(lines[0]);
      for (let i = 1; i < lines.length; i++) {
        const vals = parseCsvLine(lines[i]);
        const obj: Record<string, unknown> = {};
        headers.forEach((h, idx) => {
          obj[h] = vals[idx] ?? '';
        });
        rawObjects.push(obj);
      }
    }
  } catch (err) {
    return {
      ok: false,
      rows: [],
      errorCount: 1,
      duplicateCount: 0,
      fatalError: err instanceof Error ? err.message : 'Unable to parse import payload.',
    };
  }

  const venueServices = params.existingServices.filter((s) => s.venueId === params.venueId);
  const existingNameMap = new Map(venueServices.map((s) => [s.name.trim().toLowerCase(), s.id]));
  const seenInBatch = new Set<string>();

  const rows: CatalogImportRow[] = rawObjects.map((obj, idx) => {
    const errors: string[] = [];
    const name = String(obj[map.name] ?? '').trim();
    const category = String(obj[map.category] ?? 'General').trim() || 'General';
    const businessUnitCode = String(obj[map.businessUnitCode] ?? 'DEFAULT').trim().toUpperCase();
    const durationNum = Number(obj[map.durationMinutes]);
    const priceNum = Number(obj[map.priceVnd]);
    const description = map.description ? String(obj[map.description] ?? '').trim() : '';

    if (!name) errors.push('Missing service name.');
    if (!Number.isFinite(durationNum) || durationNum < 0) errors.push('Invalid durationMinutes (must be >= 0).');
    if (!Number.isFinite(priceNum) || priceNum < 0) errors.push('Invalid priceVnd (must be >= 0).');

    const normName = name.toLowerCase();
    let duplicateOfId: string | undefined;
    if (normName && existingNameMap.has(normName)) {
      duplicateOfId = existingNameMap.get(normName);
    } else if (normName && seenInBatch.has(normName)) {
      duplicateOfId = 'DUPLICATE_IN_BATCH';
    }
    if (normName) seenInBatch.add(normName);

    return {
      rowIndex: idx + 1,
      name,
      category,
      businessUnitCode,
      durationMinutes: Number.isFinite(durationNum) ? Math.round(durationNum) : 0,
      priceVnd: Number.isFinite(priceNum) ? Math.round(priceNum) : 0,
      description,
      duplicateOfId,
      errors,
    };
  });

  return {
    ok: true,
    rows,
    errorCount: rows.filter((r) => r.errors.length > 0).length,
    duplicateCount: rows.filter((r) => Boolean(r.duplicateOfId)).length,
  };
}

export function commitCatalogImportBatch(params: {
  ms: MultiServiceDatabase;
  venueId: string;
  format: 'CSV' | 'JSON';
  rows: CatalogImportRow[];
  skipDuplicates?: boolean;
}): { ok: boolean; nextServices: UniversalService[]; nextUnits: BusinessUnit[]; batch: CatalogImportBatch; importedCount: number } {
  const skipDuplicates = params.skipDuplicates ?? true;
  const venueUnits = params.ms.businessUnits.filter((u) => u.venueId === params.venueId);
  const createdUnits: BusinessUnit[] = [];
  const createdServices: UniversalService[] = [];
  const now = new Date().toISOString();

  for (const row of params.rows) {
    if (row.errors.length > 0) continue;
    if (skipDuplicates && row.duplicateOfId) continue;

    let unit = [...venueUnits, ...createdUnits].find((u) => u.code.toUpperCase() === row.businessUnitCode);
    if (!unit) {
      unit = venueUnits[0];
    }
    if (!unit) {
      unit = {
        id: createStableId('bu'),
        venueId: params.venueId,
        code: row.businessUnitCode || 'GEN',
        name: row.businessUnitCode || 'General Unit',
        templateCode: 'SPA_WELLNESS',
        openTime: '08:00',
        closeTime: '22:00',
        capacity: 4,
        defaultPrepMinutes: 5,
        defaultCleanMinutes: 5,
        commissionPercent: 10,
        active: true,
      };
      createdUnits.push(unit);
    }

    const sid = createStableId('srv-imp');
    createdServices.push({
      id: sid,
      code: `IMP-${String(createdServices.length + 1).padStart(3, '0')}`,
      venueId: params.venueId,
      businessUnitId: unit.id,
      category: row.category,
      name: row.name,
      description: row.description || `Imported ${row.category} service (${params.format}).`,
      imageSeedKey: 'imported-service',
      standardDurationMinutes: row.durationMinutes || 60,
      minDurationMinutes: Math.max(15, row.durationMinutes || 30),
      maxDurationMinutes: Math.max(60, (row.durationMinutes || 60) + 30),
      prepMinutes: 5,
      cleanMinutes: 5,
      basePriceVnd: row.priceVnd,
      variants: [],
      addons: [],
      resourceReq: { staffCount: 1, requiredQualifications: [] },
      maxParticipants: 4,
      allowParallelDefault: false,
      cancellationPolicy: 'Free before 4h',
      bookingPolicy: 'Standard confirmation',
      commissionType: 'PERCENT',
      commissionValue: 10,
      consumables: [],
      active: true,
    });
  }

  const batch: CatalogImportBatch = {
    id: createStableId('imp'),
    venueId: params.venueId,
    sourceFormat: params.format,
    importedServiceIds: createdServices.map((s) => s.id),
    rowCount: params.rows.length,
    errorCount: params.rows.filter((r) => r.errors.length > 0).length,
    duplicateCount: params.rows.filter((r) => Boolean(r.duplicateOfId)).length,
    rolledBack: false,
    createdAt: now,
  };

  return {
    ok: true,
    nextServices: [...createdServices, ...params.ms.services],
    nextUnits: [...createdUnits, ...params.ms.businessUnits],
    batch,
    importedCount: createdServices.length,
  };
}

/**
 * Non-destructive rollback of a single import batch (removes only services created by that batch).
 */
export function rollbackCatalogImportBatch(
  services: UniversalService[],
  batch: CatalogImportBatch
): { nextServices: UniversalService[]; nextBatch: CatalogImportBatch; removedCount: number } {
  if (batch.rolledBack) {
    return { nextServices: services, nextBatch: batch, removedCount: 0 };
  }
  const removeIds = new Set(batch.importedServiceIds);
  const nextServices = services.filter((s) => !removeIds.has(s.id));
  return {
    nextServices,
    nextBatch: { ...batch, rolledBack: true },
    removedCount: services.length - nextServices.length,
  };
}

export function calculateVenueReadinessScore(ms: MultiServiceDatabase, venueId: string): {
  score: number;
  checks: Array<{ label: string; passed: boolean; points: number }>;
} {
  const venue = ms.venues.find((v) => v.id === venueId);
  const units = ms.businessUnits.filter((u) => u.venueId === venueId);
  const services = ms.services.filter((s) => s.venueId === venueId && s.active);
  const resources = ms.resources.filter((r) => r.venueId === venueId && r.active);
  const hasStaff = resources.some((r) => r.kind === 'STAFF');

  const checks = [
    { label: 'Active venue profile & address', passed: Boolean(venue && venue.active && venue.address), points: 20 },
    { label: 'Operating hours & IANA timezone configured', passed: Boolean(venue && venue.openTime && venue.closeTime && venue.timeZone), points: 15 },
    { label: 'At least 1 active business unit', passed: units.length > 0, points: 15 },
    { label: 'At least 1 active catalog service', passed: services.length > 0, points: 20 },
    { label: 'Staff resources assigned', passed: hasStaff, points: 15 },
    { label: 'Storefront published flag set', passed: Boolean(venue && venue.published !== false), points: 15 },
  ];

  const score = checks.reduce((s, c) => s + (c.passed ? c.points : 0), 0);
  return { score, checks };
}
