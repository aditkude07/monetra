import { describe, expect, it } from 'vitest';
import { computeCashFlowForecast } from '../forecasting';
import type { Account, Invoice, Subscription, Transaction } from '@/types/finance';

describe('scenario cash flow forecasting', () => {
  const accounts: Account[] = [
    {
      id: 'acc-1',
      name: 'Main Bank',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 100_000, // ₹1,000
      isArchived: false,
      createdAt: '2026-01-01',
    },
  ];

  it('starts from verified as-of-date cash and excludes future-dated transactions from starting cash', () => {
    const txs: Transaction[] = [
      {
        id: 'tx-past',
        type: 'income',
        date: '2026-12-10',
        description: 'Confirmed payment',
        categoryId: 'c1',
        accountId: 'acc-1',
        currency: 'INR',
        amountMinor: 50_000,
        status: 'cleared',
        createdAt: '2026-12-10',
      },
      {
        id: 'tx-future',
        type: 'income',
        date: '2026-12-25',
        description: 'Future dated entry',
        categoryId: 'c1',
        accountId: 'acc-1',
        currency: 'INR',
        amountMinor: 900_000,
        status: 'pending',
        createdAt: '2026-12-12',
      },
    ];

    const res = computeCashFlowForecast({
      accounts,
      transactions: txs,
      invoices: [],
      subscriptions: [],
      reportingCurrency: 'INR',
      rates: [],
      horizonDays: 30,
      asOfDate: '2026-12-12',
    });

    expect(res.startingCashMinor).toBe(150_000); // 100k + 50k; future 900k excluded
    expect(res.series.filter((p) => !p.isProjected).length).toBe(3);
    expect(res.series.filter((p) => p.isProjected).length).toBe(3); // 30d / 10d = 3 buckets
  });

  it('computes 30/60/90-day horizons, scenario ordering, and shortfall date detection', () => {
    const invoices: Invoice[] = [
      {
        id: 'inv-1',
        invoiceNumber: 'INV-1',
        customerId: 'c1',
        issueDate: '2026-12-01',
        dueDate: '2026-12-18',
        currency: 'INR',
        lineItems: [{ id: 'l1', description: 'Work', quantity: 1, unitPriceMinor: 200_000 }],
        discountMinor: 0,
        taxRatePercent: 0,
        isDraft: false,
        isCancelled: false,
        payments: [],
        createdAt: '2026-12-01',
      },
    ];

    const subs: Subscription[] = [
      {
        id: 'sub-1',
        name: 'Heavy Cloud',
        provider: 'CloudCo',
        categoryId: 'c2',
        amountMinor: 300_000, // ₹3,000/mo drains ₹1,000 starting cash
        currency: 'INR',
        frequency: 'monthly',
        nextBillingDate: '2026-12-20',
        accountId: 'acc-1',
        status: 'active',
        createdAt: '2026-01-01',
      },
    ];

    const f60 = computeCashFlowForecast({
      accounts,
      transactions: [],
      invoices,
      subscriptions: subs,
      plannedItems: [
        {
          id: 'p1',
          type: 'outflow',
          title: 'Equipment',
          amountMinor: 250_000,
          currency: 'INR',
          expectedDate: '2027-01-10',
        },
      ],
      reportingCurrency: 'INR',
      rates: [],
      horizonDays: 60,
      conservativeDelayDays: 21,
      asOfDate: '2026-12-12',
    });

    expect(f60.series.filter((p) => p.isProjected).length).toBe(6);
    expect(f60.scenarios.optimistic.endingBalanceMinor).toBeGreaterThanOrEqual(
      f60.scenarios.conservative.endingBalanceMinor
    );
    expect(f60.scenarios.conservative.shortfallDate).not.toBeNull();
  });
});
