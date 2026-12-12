import { describe, expect, it } from 'vitest';
import {
  buildCsvContent,
  computeAccountBalances,
  computeBudgetStatuses,
  computeInvoiceSummary,
  computePeriodMetrics,
  normalizeSubscriptionCost,
  resolveDateBounds,
  validateInvoicePayment,
} from '../calculations';
import type { Account, Budget, Category, Invoice, Transaction } from '@/types/finance';

describe('financial calculation invariants', () => {
  const accounts: Account[] = [
    {
      id: 'a1',
      name: 'HDFC',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 100_000,
      isArchived: false,
      createdAt: '2026-01-01',
    },
    {
      id: 'a2',
      name: 'ICICI',
      type: 'savings',
      currency: 'INR',
      openingBalanceMinor: 50_000,
      isArchived: false,
      createdAt: '2026-01-01',
    },
  ];

  it('excludes internal transfers from revenue and expenses while updating both account balances', () => {
    const txs: Transaction[] = [
      {
        id: 't1',
        type: 'income',
        date: '2026-12-05',
        description: 'Client payment',
        categoryId: 'c1',
        accountId: 'a1',
        currency: 'INR',
        amountMinor: 40_000,
        status: 'cleared',
        createdAt: '2026-12-05',
      },
      {
        id: 't2',
        type: 'expense',
        date: '2026-12-06',
        description: 'Cloud bill',
        categoryId: 'c2',
        accountId: 'a1',
        currency: 'INR',
        amountMinor: 10_000,
        status: 'cleared',
        createdAt: '2026-12-06',
      },
      {
        id: 't3',
        type: 'transfer',
        date: '2026-12-07',
        description: 'Reserve sweep',
        accountId: 'a1',
        toAccountId: 'a2',
        currency: 'INR',
        amountMinor: 25_000,
        status: 'cleared',
        createdAt: '2026-12-07',
      },
    ];

    const bounds = resolveDateBounds('this_month', '2026-12-12');
    const metrics = computePeriodMetrics(txs, 'INR', [], bounds);
    expect(metrics.revenueMinor).toBe(40_000);
    expect(metrics.expensesMinor).toBe(10_000);
    expect(metrics.netIncomeMinor).toBe(30_000);
    expect(metrics.profitMarginPercent).toBe(75);

    const balances = computeAccountBalances(accounts, txs, 'INR', []);
    expect(balances.items[0].nativeBalanceMinor).toBe(105_000); // 100k + 40k - 10k - 25k
    expect(balances.items[1].nativeBalanceMinor).toBe(75_000); // 50k + 25k
    expect(balances.totalReportingBalanceMinor).toBe(180_000);
  });

  it('derives invoice totals, overdue status, partial payments, and prevents duplicate/overpayments', () => {
    const inv: Invoice = {
      id: 'inv-1',
      invoiceNumber: 'INV-101',
      customerId: 'cust-1',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      currency: 'INR',
      lineItems: [{ id: 'li-1', description: 'Consulting', quantity: 2, unitPriceMinor: 50_000 }],
      discountMinor: 10_000,
      taxRatePercent: 18,
      isDraft: false,
      isCancelled: false,
      payments: [
        {
          id: 'p1',
          invoiceId: 'inv-1',
          date: '2026-11-20',
          amountMinor: 50_000,
          accountId: 'a1',
          transactionId: 'tx-p1',
          reference: 'UTR-991',
          createdAt: '2026-11-20',
        },
      ],
      createdAt: '2026-11-01',
    };

    // Subtotal 100,000 - Discount 10,000 = 90,000 + 18% tax (16,200) = 106,200
    // Paid 50,000 => Outstanding 56,200; dueDate 2026-11-15 < 2026-12-12 => overdue
    const summary = computeInvoiceSummary(inv, '2026-12-12');
    expect(summary.totalMinor).toBe(106_200);
    expect(summary.outstandingMinor).toBe(56_200);
    expect(summary.status).toBe('overdue');

    // Duplicate reference blocked
    const dupCheck = validateInvoicePayment(inv, 10_000, 'utr-991', '2026-12-12');
    expect(dupCheck.valid).toBe(false);

    // Overpayment blocked
    const overCheck = validateInvoicePayment(inv, 60_000, 'UTR-992', '2026-12-12');
    expect(overCheck.valid).toBe(false);

    // Valid remaining settlement passes
    const validCheck = validateInvoicePayment(inv, 56_200, 'UTR-992', '2026-12-12');
    expect(validCheck.valid).toBe(true);
  });

  it('handles zero budgets and budget overruns accurately', () => {
    const categories: Category[] = [
      { id: 'c-zero', name: 'Events', kind: 'expense', color: '#000', icon: 'Plane' },
      { id: 'c-over', name: 'Marketing', kind: 'expense', color: '#111', icon: 'Megaphone' },
    ];
    const budgets: Budget[] = [
      { id: 'b1', categoryId: 'c-zero', month: '2026-12', allocatedMinor: 0, currency: 'INR' },
      { id: 'b2', categoryId: 'c-over', month: '2026-12', allocatedMinor: 10_000, currency: 'INR' },
    ];
    const txs: Transaction[] = [
      {
        id: 't-over',
        type: 'expense',
        date: '2026-12-08',
        description: 'Ad spend',
        categoryId: 'c-over',
        accountId: 'a1',
        currency: 'INR',
        amountMinor: 15_000,
        status: 'cleared',
        createdAt: '2026-12-08',
      },
    ];

    const statuses = computeBudgetStatuses(budgets, txs, categories, '2026-12', 'INR', []);
    expect(statuses[0].status).toBe('unbudgeted');
    expect(statuses[0].utilizationPercent).toBeNull();
    expect(statuses[1].status).toBe('exceeded');
    expect(statuses[1].remainingMinor).toBe(-5_000);
    expect(statuses[1].utilizationPercent).toBe(150);
  });

  it('normalizes subscription billing cycles and escapes CSV safely', () => {
    const yearly = normalizeSubscriptionCost(120_000, 'yearly');
    expect(yearly.monthlyMinor).toBe(10_000);
    expect(yearly.annualMinor).toBe(120_000);

    const csv = buildCsvContent(['Name', 'Note'], [['Acme, Inc.', 'Said "Hello"']]);
    expect(csv).toBe('Name,Note\r\n"Acme, Inc.","Said ""Hello"""');
  });
});
