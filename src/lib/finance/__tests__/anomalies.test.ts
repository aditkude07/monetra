import { describe, expect, it } from 'vitest';
import { detectFinancialAnomalies } from '../anomalies';
import type { Category, Transaction } from '@/types/finance';

describe('financial anomaly detection', () => {
  const categories: Category[] = [
    { id: 'cat-ops', name: 'Operations', kind: 'expense', color: '#64748B', icon: 'Monitor' },
  ];

  it('handles empty and insufficient historical datasets without false statistical alerts', () => {
    const alerts = detectFinancialAnomalies({
      transactions: [],
      categories,
      invoices: [],
      budgets: [],
      subscriptions: [],
      totalCashBalanceMinor: 500_000,
      projectedShortfallDate: null,
      reportingCurrency: 'INR',
      rates: [],
      referenceDate: '2026-12-12',
    });
    expect(alerts).toEqual([]);
  });

  it('detects potential duplicate transactions within 3 days', () => {
    const txs: Transaction[] = [
      {
        id: 't1',
        type: 'expense',
        date: '2026-12-10',
        description: 'Cloudflare Pro',
        merchant: 'Cloudflare',
        categoryId: 'cat-ops',
        accountId: 'acc-1',
        currency: 'INR',
        amountMinor: 250_000,
        status: 'cleared',
        createdAt: '2026-12-10',
      },
      {
        id: 't2',
        type: 'expense',
        date: '2026-12-11',
        description: 'Cloudflare Pro',
        merchant: 'Cloudflare',
        categoryId: 'cat-ops',
        accountId: 'acc-1',
        currency: 'INR',
        amountMinor: 250_000,
        status: 'cleared',
        createdAt: '2026-12-11',
      },
    ];

    const alerts = detectFinancialAnomalies({
      transactions: txs,
      categories,
      invoices: [],
      budgets: [],
      subscriptions: [],
      totalCashBalanceMinor: 10_000_000,
      projectedShortfallDate: null,
      reportingCurrency: 'INR',
      rates: [],
      referenceDate: '2026-12-12',
    });

    expect(alerts.some((a) => a.kind === 'duplicate_tx')).toBe(true);
  });

  it('detects IQR large expense outlier and category spike when sufficient history exists', () => {
    const baselineMonths = ['2026-09', '2026-10', '2026-11'];
    const txs: Transaction[] = [];
    let idx = 1;
    for (const m of baselineMonths) {
      for (const day of ['05', '15', '25']) {
        txs.push({
          id: `t-${idx++}`,
          type: 'expense',
          date: `${m}-${day}`,
          description: 'Regular Ops',
          categoryId: 'cat-ops',
          accountId: 'acc-1',
          currency: 'INR',
          amountMinor: 100_000, // ₹1,000 each -> ₹3,000/mo
          status: 'cleared',
          createdAt: `${m}-${day}`,
        });
      }
    }
    // Dec spike + huge outlier
    txs.push({
      id: 't-outlier',
      type: 'expense',
      date: '2026-12-10',
      description: 'Server Rack Purchase',
      merchant: 'Dell India',
      categoryId: 'cat-ops',
      accountId: 'acc-1',
      currency: 'INR',
      amountMinor: 2_500_000, // ₹25,000 vs ₹1,000 median
      status: 'cleared',
      createdAt: '2026-12-10',
    });

    const alerts = detectFinancialAnomalies({
      transactions: txs,
      categories,
      invoices: [],
      budgets: [],
      subscriptions: [],
      totalCashBalanceMinor: 50_000_000,
      projectedShortfallDate: null,
      reportingCurrency: 'INR',
      rates: [],
      dismissedIds: [],
      referenceDate: '2026-12-12',
    });

    expect(alerts.some((a) => a.kind === 'large_expense_iqr')).toBe(true);
    expect(alerts.some((a) => a.kind === 'category_spike')).toBe(true);
  });
});
