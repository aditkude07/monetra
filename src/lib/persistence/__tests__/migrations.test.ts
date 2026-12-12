import { describe, expect, it } from 'vitest';
import { migrateAppDatabase } from '../migrations';
import { IndexedDbRepository } from '../indexedDbRepository';
import { createMonetraStudioSeed } from '@/lib/seed/monetraStudioSeed';

describe('safe IndexedDB migration and Adit Kude profile persistence', () => {
  it('migrates legacy Adit Kulkarni and untouched petty cash opening balance without altering user transactions', () => {
    const legacy = createMonetraStudioSeed();
    legacy.profile.fullName = 'Adit Kulkarni';
    legacy.accounts = legacy.accounts.map((a) =>
      a.id === 'acc-cash' ? { ...a, openingBalanceMinor: 3_500_000 } : a
    );
    const originalTxCount = legacy.transactions.length;

    const { db, migrated } = migrateAppDatabase(legacy);
    expect(migrated).toBe(true);
    expect(db.profile.fullName).toBe('Adit Kude');
    expect(db.accounts.find((a) => a.id === 'acc-cash')?.openingBalanceMinor).toBe(15_000_000);
    expect(db.transactions.length).toBe(originalTxCount);
  });

  it('never overwrites custom user-edited profile names or custom petty cash balances', () => {
    const custom = createMonetraStudioSeed();
    custom.profile.fullName = 'Custom Operator';
    custom.accounts = custom.accounts.map((a) =>
      a.id === 'acc-cash' ? { ...a, openingBalanceMinor: 9_999_900 } : a
    );

    const { db, migrated } = migrateAppDatabase(custom);
    expect(migrated).toBe(false);
    expect(db.profile.fullName).toBe('Custom Operator');
    expect(db.accounts.find((a) => a.id === 'acc-cash')?.openingBalanceMinor).toBe(9_999_900);
  });

  it('persists corrected profile name Adit Kude across repository save/load cycles', async () => {
    const repo = new IndexedDbRepository();
    const initial = await repo.loadDatabase();
    expect(initial.profile.fullName).toBe('Adit Kude');
    await repo.saveDatabase({
      ...initial,
      profile: { ...initial.profile, fullName: 'Adit Kude' },
    });
    const reloaded = await repo.loadDatabase();
    expect(reloaded.profile.fullName).toBe('Adit Kude');
  });
});
