import { describe, expect, it, vi } from 'vitest';
import { MAX_SAFE_MAJOR_AMOUNT, sumMinor, toMinorUnits } from '../money';
import {
  buildCsvContent,
  computeInvoiceSummary,
  computeMonthlyCashFlow,
  computePeriodMetrics,
  resolveDateBounds,
  validateInvoicePayment,
} from '../calculations';
import { createMonetraStudioSeed, DEMO_REFERENCE_DATE } from '@/lib/seed/monetraStudioSeed';
import { askFinancialAssistant, aiResponseSchema, type SanitizedFinancialContext } from '@/lib/ai/geminiClient';
import { invoiceSchema, transactionSchema } from '@/lib/validation/schemas';
import type { Invoice } from '@/types/finance';

describe('cross-view financial consistency, safe-integer bounds & lifecycle integrity', () => {
  it('rejects monetary inputs exceeding JavaScript safe integer bounds', () => {
    expect(() => toMinorUnits(MAX_SAFE_MAJOR_AMOUNT + 100)).toThrow(
      /safe integer/i
    );
    expect(() => toMinorUnits(Number.NaN)).toThrow(/finite/i);
  });

  it('produces identical revenue, expense, and net income totals across period metrics and monthly cash flow', () => {
    const db = createMonetraStudioSeed();
    const cyBounds = resolveDateBounds('this_year', DEMO_REFERENCE_DATE);

    const metrics = computePeriodMetrics(
      db.transactions,
      db.settings.reportingCurrency,
      db.exchangeRates,
      cyBounds
    );
    const monthly = computeMonthlyCashFlow(
      db.accounts,
      db.transactions,
      db.settings.reportingCurrency,
      db.exchangeRates,
      12,
      DEMO_REFERENCE_DATE
    );

    const monthlyRevenueSum = sumMinor(monthly.map((m) => m.inflowMinor));
    const monthlyExpenseSum = sumMinor(monthly.map((m) => m.outflowMinor));
    const monthlyNetSum = sumMinor(monthly.map((m) => m.netMinor));

    expect(metrics.revenueMinor).toBe(monthlyRevenueSum);
    expect(metrics.expensesMinor).toBe(monthlyExpenseSum);
    expect(metrics.netIncomeMinor).toBe(monthlyNetSum);

    // Exported CSV preserves exact major-unit figures matching period metrics
    const csv = buildCsvContent(
      ['Metric', 'Amount'],
      [
        ['Revenue', (metrics.revenueMinor / 100).toFixed(2)],
        ['Expenses', (metrics.expensesMinor / 100).toFixed(2)],
      ]
    );
    expect(csv).toContain((metrics.revenueMinor / 100).toFixed(2));
    expect(csv).toContain((metrics.expensesMinor / 100).toFixed(2));
  });

  it('distinguishes Calendar Year (Jan-Dec 2026) from Indian Financial Year (Apr 2026 - Mar 2027)', () => {
    const db = createMonetraStudioSeed();
    const cy = resolveDateBounds('this_year', DEMO_REFERENCE_DATE);
    const fyIn = resolveDateBounds('custom', DEMO_REFERENCE_DATE, '2026-04-01', '2027-03-31');

    const cyMetrics = computePeriodMetrics(db.transactions, 'INR', db.exchangeRates, cy);
    const fyMetrics = computePeriodMetrics(db.transactions, 'INR', db.exchangeRates, fyIn);

    expect(cy.startDate).toBe('2026-01-01');
    expect(fyIn.startDate).toBe('2026-04-01');
    // Q1 2026 (Jan-Mar) is in CY 2026 but not FY 2026-27
    expect(cyMetrics.revenueMinor).toBeGreaterThan(fyMetrics.revenueMinor);
  });

  it('enforces full invoice lifecycle from unpaid -> partially_paid -> paid and blocks further payments', () => {
    const inv: Invoice = {
      id: 'inv-life-1',
      invoiceNumber: 'INV-LIFE-01',
      customerId: 'cust-1',
      issueDate: '2026-12-01',
      dueDate: '2026-12-30',
      currency: 'INR',
      lineItems: [{ id: 'l1', description: 'Architecture', quantity: 1, unitPriceMinor: 100_000 }],
      discountMinor: 0,
      taxRatePercent: 18,
      isDraft: false,
      isCancelled: false,
      payments: [],
      createdAt: '2026-12-01',
    };

    expect(computeInvoiceSummary(inv, '2026-12-12').status).toBe('unpaid');
    expect(computeInvoiceSummary(inv, '2026-12-12').totalMinor).toBe(118_000);

    // Partial payment
    expect(validateInvoicePayment(inv, 50_000, 'REF-1', '2026-12-12').valid).toBe(true);
    inv.payments.push({
      id: 'p1',
      invoiceId: inv.id,
      date: '2026-12-12',
      amountMinor: 50_000,
      accountId: 'acc-hdfc',
      transactionId: 'tx-1',
      reference: 'REF-1',
      createdAt: '2026-12-12',
    });
    expect(computeInvoiceSummary(inv, '2026-12-12').status).toBe('partially_paid');
    expect(computeInvoiceSummary(inv, '2026-12-12').outstandingMinor).toBe(68_000);

    // Remaining settlement
    expect(validateInvoicePayment(inv, 68_000, 'REF-2', '2026-12-12').valid).toBe(true);
    inv.payments.push({
      id: 'p2',
      invoiceId: inv.id,
      date: '2026-12-12',
      amountMinor: 68_000,
      accountId: 'acc-hdfc',
      transactionId: 'tx-2',
      reference: 'REF-2',
      createdAt: '2026-12-12',
    });
    expect(computeInvoiceSummary(inv, '2026-12-12').status).toBe('paid');
    expect(validateInvoicePayment(inv, 1, 'REF-3', '2026-12-12').valid).toBe(false);
  });

  it('falls back cleanly to deterministic local mode when cloud AI credentials are unavailable', async () => {
    const ctx: SanitizedFinancialContext = {
      businessName: 'Monetra Studio',
      reportingCurrency: 'INR',
      periodLabel: 'FY 2026',
      startDate: '2026-01-01',
      endDate: '2026-12-12',
      revenueMinor: 500_000,
      expensesMinor: 200_000,
      netIncomeMinor: 300_000,
      profitMarginPercent: 60,
      revenueChangePercent: null,
      expensesChangePercent: null,
      totalCashMinor: 1_000_000,
      overdueInvoices: [],
      exceededBudgets: [],
      topExpenseCategories: [],
      topSubscriptions: [],
      recentMonths: [],
      projected90dBaseEndingMinor: 1_200_000,
      projected90dShortfallDate: null,
      anomalyTitles: [],
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await askFinancialAssistant('Summarize my business performance.', ctx);
    expect(result.source).toBe('deterministic-local');
    expect(result.answer).toContain('Monetra Studio');
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('enforces Zod v4 schema validation and bounded collection limits against oversized payloads', () => {
    const validTx = transactionSchema.safeParse({
      type: 'income',
      date: '2026-12-12',
      description: 'Consulting Retainer',
      categoryId: 'cat-inc-retainer',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amount: '50000',
      status: 'cleared',
    });
    expect(validTx.success).toBe(true);

    // Transfer to same account rejected
    const badTransfer = transactionSchema.safeParse({
      type: 'transfer',
      date: '2026-12-12',
      description: 'Self transfer',
      accountId: 'acc-hdfc',
      toAccountId: 'acc-hdfc',
      currency: 'INR',
      amount: 1000,
      status: 'cleared',
    });
    expect(badTransfer.success).toBe(false);

    // Oversized invoice lineItems (> 100) rejected
    const oversizedItems = Array.from({ length: 101 }, (_, i) => ({
      id: `li-${i}`,
      description: 'Line item',
      quantity: 1,
      unitPrice: 100,
    }));
    const oversizedInvoice = invoiceSchema.safeParse({
      invoiceNumber: 'INV-BIG-1',
      customerId: 'cust-1',
      issueDate: '2026-12-01',
      dueDate: '2026-12-15',
      currency: 'INR',
      discount: 0,
      taxRatePercent: 18,
      isDraft: false,
      lineItems: oversizedItems,
    });
    expect(oversizedInvoice.success).toBe(false);

    // Oversized AI supportingMetrics (> 20) rejected
    const oversizedAi = aiResponseSchema.safeParse({
      source: 'deterministic-local',
      answer: 'Summary',
      supportingMetrics: Array.from({ length: 21 }, (_, i) => `Metric ${i}`),
      referencedSections: [],
      limitations: 'Local mode',
    });
    expect(oversizedAi.success).toBe(false);
  });
});
