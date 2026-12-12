import { openDB, type IDBPDatabase } from 'idb';
import type { AppDatabase } from '@/types/finance';
import type { DataRepository } from './repository';
import { createMonetraStudioSeed } from '../seed/monetraStudioSeed';
import { migrateAppDatabase } from './migrations';

const DB_NAME = 'monetra_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const RECORD_KEY = 'primary';

let memoryFallback: AppDatabase | null = null;

async function getDb(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return null;
  }
  try {
    return await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  } catch {
    return null;
  }
}

export class IndexedDbRepository implements DataRepository {
  readonly mode = 'local-demo' as const;

  async loadDatabase(): Promise<AppDatabase> {
    const db = await getDb();
    if (!db) {
      if (!memoryFallback) {
        memoryFallback = createMonetraStudioSeed();
      }
      const { db: migratedDb, migrated } = migrateAppDatabase(memoryFallback);
      if (migrated) {
        memoryFallback = migratedDb;
      }
      return migratedDb;
    }

    const stored = (await db.get(STORE_NAME, RECORD_KEY)) as AppDatabase | undefined;
    if (stored && stored.version === 1 && Array.isArray(stored.transactions)) {
      const { db: migratedDb, migrated } = migrateAppDatabase(stored);
      if (migrated) {
        await db.put(STORE_NAME, migratedDb, RECORD_KEY);
      }
      return migratedDb;
    }

    const seed = createMonetraStudioSeed();
    await db.put(STORE_NAME, seed, RECORD_KEY);
    return seed;
  }

  async saveDatabase(data: AppDatabase): Promise<void> {
    memoryFallback = data;
    const db = await getDb();
    if (db) {
      await db.put(STORE_NAME, data, RECORD_KEY);
    }
  }

  async resetDatabase(): Promise<AppDatabase> {
    const fresh = createMonetraStudioSeed();
    await this.saveDatabase(fresh);
    return fresh;
  }
}
