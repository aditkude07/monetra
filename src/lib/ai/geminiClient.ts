import { z } from 'zod';
import type { CurrencyCode } from '@/types/finance';
import { getSupabaseClient } from '@/lib/supabase';
import { formatCurrency } from '@/lib/finance/money';

export const aiSectionLinkSchema = z.object({
  label: z.string().max(80),
  route: z.string().startsWith('/').max(120),
});

export const aiResponseSchema = z.object({
  source: z.enum(['gemini-api', 'deterministic-local']),
  model: z.string().max(80).optional(),
  answer: z.string().min(1).max(4000),
  supportingMetrics: z.array(z.string().max(240)).max(20).default([]),
  referencedSections: z.array(aiSectionLinkSchema).max(12).default([]),
  limitations: z.string().max(600),
});

export type AIValidatedResponse = z.infer<typeof aiResponseSchema>;

/**
 * Privacy-minimized financial summary sent to Gemini or deterministic analyzer.
 * Excludes customer PII (names, emails, tax IDs) and raw transaction notes.
 */
export interface SanitizedFinancialContext {
  businessName: string;
  reportingCurrency: CurrencyCode;
  periodLabel: string;
  startDate: string;
  endDate: string;
  revenueMinor: number;
  expensesMinor: number;
  netIncomeMinor: number;
  profitMarginPercent: number | null;
  revenueChangePercent: number | null;
  expensesChangePercent: number | null;
  totalCashMinor: number;
  overdueInvoices: {
    invoiceNumber: string;
    customerCompany: string;
    dueDate: string;
    outstandingFormatted: string;
  }[];
  exceededBudgets: {
    categoryName: string;
    allocatedFormatted: string;
    actualFormatted: string;
    utilizationPercent: number | null;
  }[];
  topExpenseCategories: {
    name: string;
    amountMinor: number;
    formatted: string;
    sharePercent: number;
  }[];
  topSubscriptions: {
    name: string;
    annualMinor: number;
    annualFormatted: string;
    frequency: string;
  }[];
  recentMonths: {
    label: string;
    inflowMinor: number;
    outflowMinor: number;
    netMinor: number;
  }[];
  projected90dBaseEndingMinor: number;
  projected90dShortfallDate: string | null;
  anomalyTitles: string[];
}

export const SUGGESTED_AI_QUESTIONS = [
  'Why did my expenses increase this month?',
  'Which customers have overdue invoices?',
  'Summarize my business performance.',
  'Which subscriptions contribute most to recurring expenses?',
  'Which categories exceeded their budgets?',
  'What is my projected cash position?',
  'Compare revenue and expenses across recent months.',
  'Explain the largest changes in my financial performance.',
] as const;

export function runDeterministicFinancialAssistant(
  question: string,
  ctx: SanitizedFinancialContext
): AIValidatedResponse {
  const q = question.toLowerCase();
  const c = ctx.reportingCurrency;
  const fmt = (m: number) => formatCurrency(m, c);

  const recentLast = ctx.recentMonths[ctx.recentMonths.length - 1];
  const recentPrev = ctx.recentMonths[ctx.recentMonths.length - 2];

  if (q.includes('overdue') || q.includes('customer')) {
    const listText =
      ctx.overdueInvoices.length === 0
        ? 'All issued invoices are currently within their due dates or fully settled.'
        : ctx.overdueInvoices
            .map(
              (inv) =>
                `${inv.invoiceNumber} (${inv.customerCompany}): ${inv.outstandingFormatted}, due ${inv.dueDate}`
            )
            .join('; ');

    return {
      source: 'deterministic-local',
      answer:
        ctx.overdueInvoices.length === 0
          ? `There are 0 overdue invoices as of the current reporting date.`
          : `There are ${ctx.overdueInvoices.length} overdue invoice(s) requiring collections follow-up: ${listText}.`,
      supportingMetrics: [
        `Overdue count: ${ctx.overdueInvoices.length}`,
        ...ctx.overdueInvoices.slice(0, 3).map((i) => `${i.invoiceNumber}: ${i.outstandingFormatted}`),
      ],
      referencedSections: [
        { label: 'Invoices', route: '/invoices' },
        { label: 'Customers', route: '/customers' },
      ],
      limitations:
        'Computed locally from stored invoice records (Gemini API not connected). Uncollected invoices are excluded from cash-basis revenue.',
    };
  }

  if (q.includes('budget') || q.includes('exceeded')) {
    return {
      source: 'deterministic-local',
      answer:
        ctx.exceededBudgets.length === 0
          ? 'No expense categories have exceeded their monthly budget allocation.'
          : `${ctx.exceededBudgets.length} category budget(s) exceeded allocation: ${ctx.exceededBudgets
              .map(
                (b) =>
                  `${b.categoryName} (${b.actualFormatted} spent vs ${b.allocatedFormatted} budget, ${b.utilizationPercent ?? 'N/A'}%)`
              )
              .join('; ')}.`,
      supportingMetrics: ctx.exceededBudgets.map(
        (b) => `${b.categoryName}: ${b.actualFormatted} / ${b.allocatedFormatted}`
      ),
      referencedSections: [
        { label: 'Budgets', route: '/budgets' },
        { label: 'Expenses', route: '/expenses' },
      ],
      limitations:
        'Evaluated deterministically against Dec 2026 category budgets and cleared/pending expense transactions.',
    };
  }

  if (q.includes('subscription') || q.includes('recurring')) {
    const topSubs = ctx.topSubscriptions.slice(0, 4);
    return {
      source: 'deterministic-local',
      answer:
        topSubs.length === 0
          ? 'No active subscriptions are currently tracked.'
          : `Your highest annualized recurring commitments are: ${topSubs
              .map((s) => `${s.name} (~${s.annualFormatted}/yr, billed ${s.frequency})`)
              .join('; ')}.`,
      supportingMetrics: topSubs.map((s) => `${s.name}: ${s.annualFormatted}/yr`),
      referencedSections: [
        { label: 'Subscriptions', route: '/subscriptions' },
        { label: 'Cash Flow', route: '/cash-flow' },
      ],
      limitations:
        'Normalized annualized estimates from active subscription schedules converted at manual FX rates.',
    };
  }

  if (q.includes('projected') || q.includes('cash position') || q.includes('forecast')) {
    return {
      source: 'deterministic-local',
      answer: `Starting from ${fmt(ctx.totalCashMinor)} in active cash, the 90-day Base Case deterministic forecast projects an ending balance of ${fmt(
        ctx.projected90dBaseEndingMinor
      )}. ${
        ctx.projected90dShortfallDate
          ? `Warning: projected balance dips below zero around ${ctx.projected90dShortfallDate}.`
          : 'No cash shortfall is projected under Base Case assumptions.'
      }`,
      supportingMetrics: [
        `Current Cash: ${fmt(ctx.totalCashMinor)}`,
        `90D Base Ending Cash: ${fmt(ctx.projected90dBaseEndingMinor)}`,
      ],
      referencedSections: [
        { label: 'Cash Flow Forecast', route: '/cash-flow' },
        { label: 'Accounts', route: '/accounts' },
      ],
      limitations:
        'Forecasts are deterministic estimates based on open invoices, active subscriptions, and trailing 3-month averages — not guaranteed outcomes.',
    };
  }

  if (q.includes('increase') || q.includes('expense')) {
    const delta =
      recentLast && recentPrev ? recentLast.outflowMinor - recentPrev.outflowMinor : 0;
    const topCat = ctx.topExpenseCategories[0];
    return {
      source: 'deterministic-local',
      answer:
        recentLast && recentPrev
          ? `Expenses in ${recentLast.label} were ${fmt(recentLast.outflowMinor)} vs ${fmt(
              recentPrev.outflowMinor
            )} in ${recentPrev.label} (${delta >= 0 ? '+' : '-'}${fmt(
              Math.abs(delta)
            )} month-over-month). Across ${ctx.periodLabel}, ${
              topCat ? `${topCat.name} led spending at ${topCat.formatted} (${topCat.sharePercent}%)` : 'no expenses were recorded'
            }.`
          : `Total expenses for ${ctx.periodLabel} are ${fmt(ctx.expensesMinor)}.`,
      supportingMetrics: [
        `Period Expenses: ${fmt(ctx.expensesMinor)}`,
        ...ctx.topExpenseCategories.slice(0, 3).map((c) => `${c.name}: ${c.formatted} (${c.sharePercent}%)`),
      ],
      referencedSections: [
        { label: 'Expenses', route: '/expenses' },
        { label: 'Budgets', route: '/budgets' },
      ],
      limitations:
        'Based strictly on confirmed cash-basis expense entries in your local/cloud ledger.',
    };
  }

  if (q.includes('compare') || q.includes('recent months') || q.includes('changes')) {
    const slice = ctx.recentMonths.slice(-3);
    const summary = slice
      .map(
        (m) =>
          `${m.label}: Rev ${fmt(m.inflowMinor)} / Exp ${fmt(m.outflowMinor)} / Net ${fmt(m.netMinor)}`
      )
      .join(' | ');
    return {
      source: 'deterministic-local',
      answer: `Recent 3-month cash performance (${ctx.reportingCurrency}): ${summary}. Over ${ctx.periodLabel}, net income stands at ${fmt(
        ctx.netIncomeMinor
      )} with ${ctx.anomalyTitles.length} active anomaly alert(s) flagged for review.`,
      supportingMetrics: slice.map((m) => `${m.label}: Net ${fmt(m.netMinor)}`),
      referencedSections: [
        { label: 'Dashboard', route: '/' },
        { label: 'Financial Reports', route: '/reports' },
      ],
      limitations:
        'Derived deterministically from stored monthly cash flow totals (Gemini API not connected).',
    };
  }

  // Default: Business performance summary
  return {
    source: 'deterministic-local',
    answer: `For ${ctx.periodLabel} (${ctx.startDate} to ${ctx.endDate}), ${
      ctx.businessName
    } recorded ${fmt(ctx.revenueMinor)} in cash-basis revenue and ${fmt(
      ctx.expensesMinor
    )} in operating expenses, yielding ${fmt(ctx.netIncomeMinor)} net income${
      ctx.profitMarginPercent !== null ? ` (${ctx.profitMarginPercent}% margin)` : ''
    }. Active cash across accounts is ${fmt(ctx.totalCashMinor)}, with ${
      ctx.overdueInvoices.length
    } overdue invoice(s) and ${ctx.exceededBudgets.length} exceeded budget(s).`,
    supportingMetrics: [
      `Revenue: ${fmt(ctx.revenueMinor)}`,
      `Expenses: ${fmt(ctx.expensesMinor)}`,
      `Net Income: ${fmt(ctx.netIncomeMinor)}`,
      `Active Cash: ${fmt(ctx.totalCashMinor)}`,
    ],
    referencedSections: [
      { label: 'Dashboard', route: '/' },
      { label: 'Financial Reports', route: '/reports' },
      { label: 'Cash Flow', route: '/cash-flow' },
    ],
    limitations:
      'Generated by Monetra’s deterministic ledger analyzer (Local Mode). Connect Supabase Edge Functions + Gemini API key for natural-language AI explanations.',
  };
}

/**
 * Queries the secure server-side Gemini Edge Function when Supabase is configured and signed in;
 * otherwise transparently runs deterministic local analysis without simulating Gemini.
 */
export async function askFinancialAssistant(
  question: string,
  ctx: SanitizedFinancialContext
): Promise<AIValidatedResponse> {
  const supabase = getSupabaseClient();
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;

  if (supabase && supabaseUrl) {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    if (token) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        // Never send customer PII (company/email) to external AI when avoidable
        const minimalSnapshot = {
          businessName: ctx.businessName,
          reportingCurrency: ctx.reportingCurrency,
          periodLabel: ctx.periodLabel,
          revenueFormatted: formatCurrency(ctx.revenueMinor, ctx.reportingCurrency),
          expensesFormatted: formatCurrency(ctx.expensesMinor, ctx.reportingCurrency),
          netIncomeFormatted: formatCurrency(ctx.netIncomeMinor, ctx.reportingCurrency),
          profitMarginPercent: ctx.profitMarginPercent,
          totalCashFormatted: formatCurrency(ctx.totalCashMinor, ctx.reportingCurrency),
          overdueInvoiceCount: ctx.overdueInvoices.length,
          overdueInvoiceTotalFormatted:
            ctx.overdueInvoices.map((i) => `${i.invoiceNumber}: ${i.outstandingFormatted}`).join(', ') || 'None',
          exceededBudgetCategories: ctx.exceededBudgets.map((b) => b.categoryName),
          topExpenseCategories: ctx.topExpenseCategories.map((c) => ({
            name: c.name,
            formatted: c.formatted,
            sharePercent: c.sharePercent,
          })),
          topSubscriptions: ctx.topSubscriptions.map((s) => ({
            name: s.name,
            annualFormatted: s.annualFormatted,
          })),
          recentMonthsSummary: ctx.recentMonths.slice(-4).map((m) => ({
            month: m.label,
            revenueFormatted: formatCurrency(m.inflowMinor, ctx.reportingCurrency),
            expensesFormatted: formatCurrency(m.outflowMinor, ctx.reportingCurrency),
            netFormatted: formatCurrency(m.netMinor, ctx.reportingCurrency),
          })),
          projectedBase90dEndingFormatted: formatCurrency(
            ctx.projected90dBaseEndingMinor,
            ctx.reportingCurrency
          ),
          anomalySummaries: ctx.anomalyTitles,
        };

        const res = await fetch(`${supabaseUrl}/functions/v1/ai-insights`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ question, snapshot: minimalSnapshot }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`Edge Function returned HTTP ${res.status}`);
        }
        const json = await res.json();
        const validated = aiResponseSchema.safeParse({
          source: 'gemini-api',
          model: json.model,
          answer: json.answer,
          supportingMetrics: json.supportingMetrics,
          referencedSections: json.referencedSections,
          limitations:
            json.limitations ??
            'AI explanations are read-only interpretations of pre-calculated ledger metrics.',
        });
        if (!validated.success) {
          throw new Error('Gemini API returned an invalid response structure.');
        }
        return validated.data;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return runDeterministicFinancialAssistant(question, ctx);
}
