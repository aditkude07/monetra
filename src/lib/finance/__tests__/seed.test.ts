import { describe, expect, it } from 'vitest';
import { createMonetraStudioSeed, DEMO_REFERENCE_DATE } from '@/lib/seed/monetraStudioSeed';
import {
  computeAccountBalances,
  computeBudgetStatuses,
  computeInvoiceSummary,
  computePeriodMetrics,
  resolveDateBounds,
} from '../calculations';

describe('Monetra Studio 12-month seed dataset consistency', () => {
  it('meets realistic record volume targets and maintains strict relational & financial integrity', () => {
    const db = createMonetraStudioSeed();

    expect(db.accounts.length).toBe(4);
    expect(db.categories.length).toBe(12);
    expect(db.customers.length).toBe(16);
    expect(db.invoices.length).toBe(28);
    expect(db.subscriptions.length).toBe(11);
    expect(db.budgets.length).toBe(8);
    expect(db.goals.length).toBe(5);
    expect(db.transactions.length).toBeGreaterThanOrEqual(150);

    // Every invoice payment must link 1:1 to an existing income transaction
    for (const inv of db.invoices) {
      for (const pay of inv.payments) {
        const tx = db.transactions.find((t) => t.id === pay.transactionId);
        expect(tx).toBeDefined();
        expect(tx?.type).toBe('income');
        expect(tx?.invoiceId).toBe(inv.id);
        expect(tx?.amountMinor).toBe(pay.amountMinor);
      }
    }

    // Period metrics and account balances compute without missing FX rates
    const bounds = resolveDateBounds('this_year', DEMO_REFERENCE_DATE);
    const metrics = computePeriodMetrics(db.transactions, 'INR', db.exchangeRates, bounds);
    expect(metrics.missingRatePairs).toEqual([]);
    expect(metrics.revenueMinor).toBeGreaterThan(0);
    expect(metrics.expensesMinor).toBeGreaterThan(0);

    const balances = computeAccountBalances(db.accounts, db.transactions, 'INR', db.exchangeRates);
    expect(balances.missingRatePairs).toEqual([]);
    expect(balances.totalReportingBalanceMinor).toBeGreaterThan(0);

    // Seed includes paid, partial, unpaid, overdue, draft, and cancelled invoices
    const statuses = new Set(db.invoices.map((i) => computeInvoiceSummary(i, DEMO_REFERENCE_DATE).status));
    expect(statuses.has('paid')).toBe(true);
    expect(statuses.has('partially_paid')).toBe(true);
    expect(statuses.has('unpaid')).toBe(true);
    expect(statuses.has('overdue')).toBe(true);
    expect(statuses.has('draft')).toBe(true);
    expect(statuses.has('cancelled')).toBe(true);

    // Dec 2026 budgets include at least one exceeded category
    const decBudgets = computeBudgetStatuses(
      db.budgets,
      db.transactions,
      db.categories,
      '2026-12',
      'INR',
      db.exchangeRates
    );
    expect(decBudgets.some((b) => b.status === 'exceeded')).toBe(true);
  });
});
