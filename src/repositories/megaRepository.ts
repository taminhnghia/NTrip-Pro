import type { DemoDatabase } from '../types/domain';
import type { MegaReleaseDatabase } from '../types/mega';
import { loadDemoDatabase, saveDemoDatabase } from './demoDb';

export interface MegaRepository {
  loadRoot(): Promise<DemoDatabase>;
  saveRoot(db: DemoDatabase): Promise<void>;
  loadMega(): Promise<MegaReleaseDatabase | undefined>;
  saveMega(mega: MegaReleaseDatabase): Promise<void>;
}

export class LocalIndexedDbMegaRepository implements MegaRepository {
  async loadRoot(): Promise<DemoDatabase> {
    return loadDemoDatabase();
  }

  async saveRoot(db: DemoDatabase): Promise<void> {
    await saveDemoDatabase(db);
  }

  async loadMega(): Promise<MegaReleaseDatabase | undefined> {
    const root = await loadDemoDatabase();
    return root.mega;
  }

  async saveMega(mega: MegaReleaseDatabase): Promise<void> {
    const root = await loadDemoDatabase();
    await saveDemoDatabase({ ...root, mega });
  }
}

export const megaRepository: MegaRepository = new LocalIndexedDbMegaRepository();
