import type { AppDatabase } from '@/types/finance';

export type PersistenceMode = 'local-demo' | 'supabase';

export interface DataRepository {
  readonly mode: PersistenceMode;
  loadDatabase(): Promise<AppDatabase>;
  saveDatabase(db: AppDatabase): Promise<void>;
  resetDatabase(): Promise<AppDatabase>;
}
