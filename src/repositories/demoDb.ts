import { APP_CONFIG } from '../config/app';
import { generateB2BSeed } from '../data/seeds/b2bSeed';
import { generateDemoDatabase, SCHEMA_VERSION } from '../data/seeds/demoSeed';
import { generateMarketplaceSeed } from '../data/seeds/marketplaceSeed';
import { applyV132Migration, V132_MIGRATION_VERSION } from '../data/seeds/v132Seed';
import { applyV140Migration, V140_MIGRATION_VERSION } from '../data/seeds/v140Seed';
import { generateV13Seed } from '../data/seeds/v13Seed';
import type { DemoDatabase, OnboardingDraft } from '../types/domain';

const STORE_NAME = 'app_state';
const DB_KEY = 'ntrip_pro_demo_db';
const ONBOARDING_KEY = 'ntrip_pro_onboarding_draft';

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

export async function saveDemoDatabase(data: DemoDatabase): Promise<void> {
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
