import type { AppDatabase } from '@/types/finance';

/**
 * Safe, idempotent migration for persisted IndexedDB databases.
 * Updates legacy Phase 1 demo profile name ("Adit Kulkarni" -> "Adit Kude")
 * and untouched petty cash seed opening balance (3,500,000 -> 15,000,000 minor units)
 * without overwriting any user-edited financial records or deleting existing data.
 */
export function migrateAppDatabase(stored: AppDatabase): {
  db: AppDatabase;
  migrated: boolean;
} {
  let migrated = false;
  let next: AppDatabase = stored;

  if (stored.profile?.fullName === 'Adit Kulkarni') {
    next = {
      ...next,
      profile: {
        ...next.profile,
        fullName: 'Adit Kude',
      },
    };
    migrated = true;
  }

  // Only migrate the untouched Phase 1 seed petty cash opening balance if workspace is Monetra Studio
  if (stored.workspaceId === 'ws-monetra-studio' && Array.isArray(stored.accounts)) {
    const pettyCash = stored.accounts.find(
      (a) =>
        a.id === 'acc-cash' &&
        a.name === 'Studio Petty Cash' &&
        a.openingBalanceMinor === 3_500_000
    );
    if (pettyCash) {
      next = {
        ...next,
        accounts: next.accounts.map((a) =>
          a.id === 'acc-cash' ? { ...a, openingBalanceMinor: 15_000_000 } : a
        ),
      };
      migrated = true;
    }
  }

  if (!Array.isArray(next.dismissedAnomalyIds)) {
    next = { ...next, dismissedAnomalyIds: [] };
    migrated = true;
  }

  if (!Array.isArray(next.readNotificationIds)) {
    next = { ...next, readNotificationIds: [] };
    migrated = true;
  }

  if (!Array.isArray(next.plannedCashFlowItems)) {
    next = { ...next, plannedCashFlowItems: [] };
    migrated = true;
  }

  return { db: next, migrated };
}
