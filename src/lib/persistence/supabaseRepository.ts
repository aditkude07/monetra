import type { AppDatabase } from '@/types/finance';
import type { DataRepository } from './repository';
import { getSupabaseClient } from '../supabase';
import { IndexedDbRepository } from './indexedDbRepository';
import { createMonetraStudioSeed } from '../seed/monetraStudioSeed';

/**
 * Modular Supabase Repository Adapter.
 * Uses normalized PostgreSQL tables defined in `supabase/migrations/0001_initial_schema.sql`
 * once cloud provisioning is approved and credentials are supplied in `.env.local`.
 * Until then, Monetra automatically uses `IndexedDbRepository` (Local Demo Mode).
 */
export class SupabaseRepository implements DataRepository {
  readonly mode = 'supabase' as const;
  private fallback = new IndexedDbRepository();

  async loadDatabase(): Promise<AppDatabase> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return this.fallback.loadDatabase();
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return createMonetraStudioSeed();
    }

    const { data, error } = await supabase
      .from('workspace_snapshots')
      .select('payload')
      .eq('user_id', sessionData.session.user.id)
      .maybeSingle();

    if (error || !data?.payload) {
      return this.fallback.loadDatabase();
    }

    return data.payload as AppDatabase;
  }

  async saveDatabase(db: AppDatabase): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return this.fallback.saveDatabase(db);
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return this.fallback.saveDatabase(db);
    }

    await supabase.from('workspace_snapshots').upsert({
      workspace_id: db.workspaceId,
      user_id: sessionData.session.user.id,
      payload: db,
      updated_at: new Date().toISOString(),
    });
  }

  async resetDatabase(): Promise<AppDatabase> {
    const fresh = createMonetraStudioSeed();
    await this.saveDatabase(fresh);
    return fresh;
  }
}

export function createRepository(): DataRepository {
  const supabase = getSupabaseClient();
  return supabase ? new SupabaseRepository() : new IndexedDbRepository();
}
