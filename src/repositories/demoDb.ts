import { APP_CONFIG } from '../config/app';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import { generateDemoDatabase, SCHEMA_VERSION } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { applyV132Migration, V132_MIGRATION_VERSION } from '../data/seeds/v132Seed';
import { applyV140Migration, V140_MIGRATION_VERSION } from '../data/seeds/v140Seed';
import { applyV180Migration, V180_MIGRATION_VERSION } from '../data/seeds/v180Seed';
import { applyMultiServiceMigration, MULTI_SERVICE_MIGRATION_VERSION } from '../data/seeds/multiServiceSeed';
import { applyRelease03Migration, RELEASE_03_MIGRATION_VERSION } from '../data/seeds/release03Seed';
import { applyRelease04Migration, RELEASE_04_MIGRATION_VERSION } from '../data/seeds/release04Seed';
import { applyRelease05Migration, RELEASE_05_MIGRATION_VERSION } from '../data/seeds/release05Seed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import type { DemoDatabase, OnboardingDraft } from '../types/domain';

const STORE_NAME = 'app_state';
const DB_KEY = 'ntrip_pro_demo_db';
const ONBOARDING_KEY = 'ntrip_pro_onboarding_draft';
const BACKUP_KEY = 'ntrip_pro_last_backup_meta';

let memoryFallback: DemoDatabase | null = null;

function ensureMarketplaceSlice(db: DemoDatabase): DemoDatabase {
  let nextDb = db;
  if (!nextDb.marketplace || !Array.isArray(nextDb.marketplace.listings) || nextDb.marketplace.listings.length === 0) {
    nextDb = {
      ...nextDb,
      marketplace: generateMarketplaceSeed(nextDb),
    };
  }
  if (nextDb.marketplace && !nextDb.marketplace.b2b) {
    nextDb = {
      ...nextDb,
      marketplace: {
        ...nextDb.marketplace,
        b2b: generateB2BSeed(nextDb, nextDb.marketplace),
      },
    };
  }
  if (nextDb.marketplace && !nextDb.marketplace.v13) {
    nextDb = {
      ...nextDb,
      marketplace: {
        ...nextDb.marketplace,
        v13: generateV13Seed(nextDb, nextDb.marketplace),
      },
    };
  }
  if (nextDb.marketplace?.v13 && nextDb.marketplace.v13.migrationVersion !== V132_MIGRATION_VERSION) {
    nextDb = applyV132Migration(nextDb);
  }
  if (!nextDb.v14 || nextDb.v14.migrationVersion !== V140_MIGRATION_VERSION) {
    nextDb = applyV140Migration(nextDb);
  }
  if (!nextDb.mega || nextDb.mega.migrationVersion !== V180_MIGRATION_VERSION) {
    nextDb = applyV180Migration(nextDb);
  }
  if (!nextDb.multiService || nextDb.multiService.migrationVersion !== MULTI_SERVICE_MIGRATION_VERSION && nextDb.multiService.migrationVersion !== RELEASE_03_MIGRATION_VERSION) {
    nextDb = applyMultiServiceMigration(nextDb);
  }
  if (nextDb.multiService && (!nextDb.multiService.release03 || nextDb.multiService.release03.migrationVersion !== RELEASE_03_MIGRATION_VERSION)) {
    nextDb = {
      ...nextDb,
      multiService: applyRelease03Migration(nextDb.multiService),
    };
  }
  if (nextDb.multiService && (!nextDb.multiService.release04 || nextDb.multiService.release04.migrationVersion !== RELEASE_04_MIGRATION_VERSION)) {
    nextDb = {
      ...nextDb,
      multiService: applyRelease04Migration(nextDb.multiService),
    };
  }
  if (nextDb.multiService && (!nextDb.multiService.release05 || nextDb.multiService.release05.migrationVersion !== RELEASE_05_MIGRATION_VERSION)) {
    nextDb = {
      ...nextDb,
      multiService: applyRelease05Migration(nextDb.multiService),
    };
  }
  return nextDb;
}

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(APP_CONFIG.dbName, APP_CONFIG.dbVersion);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadDemoDatabase(): Promise<DemoDatabase> {
  if (!hasIndexedDb()) {
    if (!memoryFallback) memoryFallback = ensureMarketplaceSlice(generateDemoDatabase());
    return memoryFallback;
  }

  try {
    const db = await openDb();
    const record = await new Promise<DemoDatabase | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(DB_KEY);
      req.onsuccess = () => resolve(req.result as DemoDatabase | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (record && record.schemaVersion === SCHEMA_VERSION && Array.isArray(record.properties) && record.properties.length > 0) {
      const migrated = ensureMarketplaceSlice(record);
      if (migrated !== record) {
        await saveDemoDatabase(migrated);
      }
      return migrated;
    }

    const seeded = ensureMarketplaceSlice(generateDemoDatabase());
    await saveDemoDatabase(seeded);
    return seeded;
  } catch {
    if (!memoryFallback) memoryFallback = ensureMarketplaceSlice(generateDemoDatabase());
    return memoryFallback;
  }
}

let writeChain: Promise<unknown> = Promise.resolve();
let currentDbRevision = 1;

export function getCurrentDbRevision(): number {
  return currentDbRevision;
}

/**
 * Serializes local IndexedDB writes in strict FIFO order to prevent silent data loss
 * from concurrent overlapping read-modify-write cycles inside the browser session.
 */
export async function runSerializedDbTransaction<T>(
  mutator: (db: DemoDatabase, revision: number) => Promise<{ nextDb: DemoDatabase; result: T }> | { nextDb: DemoDatabase; result: T },
  expectedRevision?: number
): Promise<{ ok: boolean; result?: T; revision: number; error?: string }> {
  let outcome: { ok: boolean; result?: T; revision: number; error?: string } = {
    ok: false,
    revision: currentDbRevision,
  };

  const runWithOptionalWebLock = async (fn: () => Promise<void>) => {
    const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: { request: (name: string, cb: () => Promise<void>) => Promise<void> } }).locks : undefined;
    if (locks && typeof locks.request === 'function') {
      await locks.request('ntrip_pro_db_lock', fn);
      return;
    }
    await fn();
  };

  const task = writeChain.then(() =>
    runWithOptionalWebLock(async () => {
      if (expectedRevision !== undefined && expectedRevision !== currentDbRevision) {
        outcome = {
          ok: false,
          revision: currentDbRevision,
          error: `Stale database revision (expected ${expectedRevision}, current ${currentDbRevision}). Reload and retry.`,
        };
        return;
      }
      const current = await loadDemoDatabase();
      const { nextDb, result } = await mutator(current, currentDbRevision);
      await saveDemoDatabaseImmediate(nextDb);
      currentDbRevision += 1;
      broadcastRevision(currentDbRevision);
      outcome = { ok: true, result, revision: currentDbRevision };
    })
  );

  writeChain = task.catch(() => undefined);
  await task;
  return outcome;
}

export function isWebLocksSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof (navigator as Navigator & { locks?: { request?: unknown } }).locks?.request === 'function';
}

export function previewBackupJsonSummary(rawJson: string): {
  ok: boolean;
  error?: string;
  schemaVersion?: number;
  propertyCount?: number;
  reservationCount?: number;
  multiServiceBookingCount?: number;
  v3OrderCount?: number;
  release04Version?: number;
} {
  const res = validateDemoDatabasePayload(rawJson);
  if (!res.ok || !res.db) return { ok: false, error: res.error };
  return {
    ok: true,
    schemaVersion: res.db.schemaVersion,
    propertyCount: res.db.properties.length,
    reservationCount: res.db.reservations.length,
    multiServiceBookingCount: res.db.multiService?.bookings.length ?? 0,
    v3OrderCount: res.db.multiService?.release03?.v3Orders.length ?? 0,
    release04Version: res.db.multiService?.release04?.migrationVersion,
  };
}

function broadcastRevision(rev: number): void {
  try {
    if (typeof window !== 'undefined' && typeof window.BroadcastChannel !== 'undefined') {
      const ch = new window.BroadcastChannel('ntrip_pro_db_sync');
      ch.postMessage({ type: 'DB_REVISION', revision: rev, at: Date.now() });
      ch.close();
    }
  } catch {
    // Graceful ignore if browser restricts BroadcastChannel
  }
}

async function saveDemoDatabaseImmediate(data: DemoDatabase): Promise<void> {
  memoryFallback = data;
  if (!hasIndexedDb()) return;

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(data, DB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Graceful fallback keeps memory state active
  }
}

export async function saveDemoDatabase(data: DemoDatabase): Promise<void> {
  const task = writeChain.then(async () => {
    await saveDemoDatabaseImmediate(data);
    currentDbRevision += 1;
  });
  writeChain = task.catch(() => undefined);
  await task;
}

export async function resetDemoDatabase(): Promise<DemoDatabase> {
  const fresh = ensureMarketplaceSlice(generateDemoDatabase());
  await saveDemoDatabase(fresh);
  return fresh;
}

export function loadOnboardingDraft(): OnboardingDraft | null {
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    return raw ? (JSON.parse(raw) as OnboardingDraft) : null;
  } catch {
    return null;
  }
}

export function saveOnboardingDraft(draft: OnboardingDraft): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(draft));
  } catch {
    // ignore quota error
  }
}

export function clearOnboardingDraft(): void {
  try {
    localStorage.removeItem(ONBOARDING_KEY);
  } catch {
    // ignore
  }
}

export interface BackupMeta {
  savedAt: string;
  sizeBytes: number;
  version: string;
  mode: string;
  propertyCount: number;
  multiServiceBookingCount: number;
}

const BACKUP_SNAPSHOT_KEY = 'ntrip_pro_backup_snapshot';
let memoryBackupSnapshot: string | null = null;

function setBackupMeta(meta: BackupMeta): void {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota error
  }
}

export function getLastBackupMeta(): BackupMeta | null {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    return raw ? (JSON.parse(raw) as BackupMeta) : null;
  } catch {
    return null;
  }
}

export function validateDemoDatabasePayload(rawJson: string): { ok: boolean; db?: DemoDatabase; error?: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<DemoDatabase>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup JSON must be an object.' };
    }
    if (typeof parsed.schemaVersion !== 'number') {
      return { ok: false, error: 'Missing numeric schemaVersion.' };
    }
    if (!Array.isArray(parsed.properties) || parsed.properties.length === 0) {
      return { ok: false, error: 'Missing valid properties array.' };
    }
    if (!Array.isArray(parsed.companies) || !Array.isArray(parsed.reservations)) {
      return { ok: false, error: 'Missing required companies or reservations arrays.' };
    }
    return { ok: true, db: ensureMarketplaceSlice(parsed as DemoDatabase) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON payload.' };
  }
}

export async function exportDemoDatabaseJson(): Promise<string> {
  const db = await loadDemoDatabase();
  return JSON.stringify(
    {
      ...db,
      exportedAt: new Date().toISOString(),
      exportedFromVersion: APP_CONFIG.version,
      exportedMode: APP_CONFIG.mode,
    },
    null,
    2
  );
}

export async function importDemoDatabaseJson(rawJson: string): Promise<{ ok: boolean; error?: string }> {
  const validation = validateDemoDatabasePayload(rawJson);
  if (!validation.ok || !validation.db) {
    return { ok: false, error: validation.error ?? 'Validation failed.' };
  }
  await saveDemoDatabase(validation.db);
  return { ok: true };
}

export async function saveBackupSnapshot(): Promise<BackupMeta> {
  const json = await exportDemoDatabaseJson();
  const db = await loadDemoDatabase();
  memoryBackupSnapshot = json;

  if (hasIndexedDb()) {
    try {
      const idb = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = idb.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(json, BACKUP_SNAPSHOT_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      idb.close();
    } catch {
      // Fallback keeps memory snapshot active
    }
  }

  const meta: BackupMeta = {
    savedAt: new Date().toISOString(),
    sizeBytes: new Blob([json]).size,
    version: APP_CONFIG.version,
    mode: APP_CONFIG.mode,
    propertyCount: db.properties.length,
    multiServiceBookingCount: db.multiService?.bookings.length ?? 0,
  };
  setBackupMeta(meta);
  return meta;
}

export async function restoreBackupSnapshot(): Promise<{ ok: boolean; error?: string }> {
  let raw: string | null = memoryBackupSnapshot;

  if (hasIndexedDb()) {
    try {
      const idb = await openDb();
      const stored = await new Promise<string | undefined>((resolve, reject) => {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(BACKUP_SNAPSHOT_KEY);
        req.onsuccess = () => resolve(req.result as string | undefined);
        req.onerror = () => reject(req.error);
      });
      idb.close();
      if (typeof stored === 'string') raw = stored;
    } catch {
      // Keep memoryBackupSnapshot fallback
    }
  }

  if (!raw) {
    return { ok: false, error: 'No local backup snapshot found.' };
  }

  return importDemoDatabaseJson(raw);
}

