import { describe, expect, it } from 'vitest';
import { buildNotifications } from '../notifications';
import { buildCsvContent, sanitizeCsvCell } from '../calculations';
import { aiResponseSchema, runDeterministicFinancialAssistant, type SanitizedFinancialContext } from '@/lib/ai/geminiClient';
import type { Invoice } from '@/types/finance';

describe('notifications, CSV formula protection, and AI validation', () => {
  it('deduplicates notifications with stable IDs and honors preferences & read state', () => {
    const overdueInv: Invoice = {
      id: 'inv-od-1',
      invoiceNumber: 'INV-900',
      customerId: 'cust-1',
      issueDate: '2026-10-01',
      dueDate: '2026-10-15',
      currency: 'INR',
      lineItems: [{ id: 'l1', description: 'Work', quantity: 1, unitPriceMinor: 50_000 }],
      discountMinor: 0,
      taxRatePercent: 0,
      isDraft: false,
      isCancelled: false,
      payments: [],
      createdAt: '2026-10-01',
    };

    const first = buildNotifications({
      invoices: [overdueInv],
      subscriptions: [],
      budgets: [],
      goals: [],
      anomalies: [],
      shortfallDate: null,
      preferences: { overdueInvoices: true, budgetWarnings: true, upcomingRenewals: true },
      readIds: ['notif-inv-overdue-inv-od-1'],
      reportingCurrency: 'INR',
      rates: [],
      referenceDate: '2026-12-12',
    });

    expect(first.length).toBe(1);
    expect(first[0].id).toBe('notif-inv-overdue-inv-od-1');
    expect(first[0].read).toBe(true);

    // Disabled preference hides invoice notifications
    const disabled = buildNotifications({
      invoices: [overdueInv],
      subscriptions: [],
      budgets: [],
      goals: [],
      anomalies: [],
      shortfallDate: null,
      preferences: { overdueInvoices: false, budgetWarnings: true, upcomingRenewals: true },
      reportingCurrency: 'INR',
      rates: [],
      referenceDate: '2026-12-12',
    });
    expect(disabled.length).toBe(0);
  });

  it('protects CSV exports from spreadsheet formula injection while keeping negative numbers intact', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe('\'+SUM(A1:A2)');
    expect(sanitizeCsvCell('@malicious')).toBe('\'@malicious');
    expect(sanitizeCsvCell('-1250.00')).toBe('-1250.00');
    expect(sanitizeCsvCell('-cmd|foo')).toBe('\'-cmd|foo');

    const csv = buildCsvContent(['Desc', 'Amount'], [['=1+1', '-500.00']]);
    expect(csv).toBe('Desc,Amount\r\n\'=1+1,-500.00');
  });

  it('validates AI response shape and runs deterministic local assistant reliably', () => {
    const ctx: SanitizedFinancialContext = {
      businessName: 'Monetra Studio',
      reportingCurrency: 'INR',
      periodLabel: 'FY 2026',
      startDate: '2026-01-01',
      endDate: '2026-12-12',
      revenueMinor: 8_000_000,
      expensesMinor: 4_500_000,
      netIncomeMinor: 3_500_000,
      profitMarginPercent: 43.8,
      revenueChangePercent: 12.5,
      expensesChangePercent: 5.1,
      totalCashMinor: 4_000_000,
      overdueInvoices: [
        {
          invoiceNumber: 'INV-2026-021',
          customerCompany: 'MetroFleet',
          dueDate: '2026-11-12',
          outstandingFormatted: '₹2,59,600.00',
        },
      ],
      exceededBudgets: [],
      topExpenseCategories: [
        { name: 'Payroll', amountMinor: 2_500_000, formatted: '₹25,000.00', sharePercent: 55.5 },
      ],
      topSubscriptions: [],
      recentMonths: [
        { label: "Nov '26", inflowMinor: 700_000, outflowMinor: 400_000, netMinor: 300_000 },
        { label: "Dec '26", inflowMinor: 800_000, outflowMinor: 500_000, netMinor: 300_000 },
      ],
      projected90dBaseEndingMinor: 4_800_000,
      projected90dShortfallDate: null,
      anomalyTitles: [],
    };

    const res = runDeterministicFinancialAssistant('Which customers have overdue invoices?', ctx);
    const parsed = aiResponseSchema.safeParse(res);
    expect(parsed.success).toBe(true);
    expect(res.source).toBe('deterministic-local');
    expect(res.answer).toContain('INV-2026-021');

    // Invalid API shape is rejected by schema
    const bad = aiResponseSchema.safeParse({ source: 'gemini-api', answer: '' });
    expect(bad.success).toBe(false);
  });
});
