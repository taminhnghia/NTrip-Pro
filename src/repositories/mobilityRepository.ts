import type { DemoDatabase } from '../types/domain';
import type { HospitalityV14Database } from '../types/v14';
import { loadDemoDatabase, saveDemoDatabase } from './demoDb';

/**
 * MobilityRepository decouples V1.4.0 hospitality multi-service & mobility persistence
 * from UI/store code so a future API/SQL adapter can replace the local IndexedDB adapter.
 */
export interface MobilityRepository {
  load(): Promise<HospitalityV14Database | undefined>;
  save(v14: HospitalityV14Database): Promise<void>;
  loadRoot(): Promise<DemoDatabase>;
  saveRoot(db: DemoDatabase): Promise<void>;
}

export class LocalDemoMobilityRepository implements MobilityRepository {
  async load(): Promise<HospitalityV14Database | undefined> {
    const db = await loadDemoDatabase();
    return db.v14;
  }

  async save(v14: HospitalityV14Database): Promise<void> {
    const db = await loadDemoDatabase();
    await saveDemoDatabase({ ...db, v14 });
  }

  async loadRoot(): Promise<DemoDatabase> {
    return loadDemoDatabase();
  }

  async saveRoot(db: DemoDatabase): Promise<void> {
    await saveDemoDatabase(db);
  }
}

export const mobilityRepository: MobilityRepository = new LocalDemoMobilityRepository();
