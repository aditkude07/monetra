import type {
  Account,
  BillingFrequency,
  Budget,
  Category,
  CurrencyCode,
  DateRangePreset,
  ExchangeRate,
  Invoice,
  InvoiceStatus,
  Subscription,
  Transaction,
} from '@/types/finance';
import {
  addMinor,
  calculatePercent,
  calculatePercentChange,
  formatCurrency,
  multiplyMinor,
  subMinor,
  sumMinor,
} from './money';
import { convertAmountMinor, convertTransactionMinor } from './currency';

export interface DateBounds {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  label: string;
}

export function resolveDateBounds(
  preset: DateRangePreset,
  referenceDate = '2026-12-12',
  customStart?: string,
  customEnd?: string
): DateBounds {
  const ref = new Date(`${referenceDate}T00:00:00Z`);
  const year = ref.getUTCFullYear();
  const month = ref.getUTCMonth(); // 0-indexed

  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const addMonths = (y: number, m: number, delta: number, day = 1) =>
    new Date(Date.UTC(y, m + delta, day));

  if (preset === 'this_month') {
    const start = fmt(addMonths(year, month, 0, 1));
    const end = fmt(new Date(Date.UTC(year, month + 1, 0)));
    const prevStart = fmt(addMonths(year, month, -1, 1));
    const prevEnd = fmt(new Date(Date.UTC(year, month, 0)));
    return { startDate: start, endDate: end, prevStartDate: prevStart, prevEndDate: prevEnd, label: 'This Month' };
  }

  if (preset === 'last_3_months') {
    const start = fmt(addMonths(year, month, -2, 1));
    const end = fmt(new Date(Date.UTC(year, month + 1, 0)));
    const prevStart = fmt(addMonths(year, month, -5, 1));
    const prevEnd = fmt(new Date(Date.UTC(year, month - 2, 0)));
    return { startDate: start, endDate: end, prevStartDate: prevStart, prevEndDate: prevEnd, label: 'Last 3 Months' };
  }

  if (preset === 'last_6_months') {
    const start = fmt(addMonths(year, month, -5, 1));
    const end = fmt(new Date(Date.UTC(year, month + 1, 0)));
    const prevStart = fmt(addMonths(year, month, -11, 1));
    const prevEnd = fmt(new Date(Date.UTC(year, month - 5, 0)));
    return { startDate: start, endDate: end, prevStartDate: prevStart, prevEndDate: prevEnd, label: 'Last 6 Months' };
  }

  if (preset === 'this_year') {
    return {
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      prevStartDate: `${year - 1}-01-01`,
      prevEndDate: `${year - 1}-12-31`,
      label: `FY ${year}`,
    };
  }

  if (preset === 'custom' && customStart && customEnd) {
    const startMs = Date.parse(`${customStart}T00:00:00Z`);
    const endMs = Date.parse(`${customEnd}T00:00:00Z`);
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
    const prevEnd = new Date(startMs - 86_400_000);
    const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86_400_000);
    return {
      startDate: customStart,
      endDate: customEnd,
      prevStartDate: fmt(prevStart),
      prevEndDate: fmt(prevEnd),
      label: `${customStart} – ${customEnd}`,
    };
  }

  return {
    startDate: '2000-01-01',
    endDate: '2099-12-31',
    prevStartDate: '1990-01-01',
    prevEndDate: '1999-12-31',
    label: 'All Time',
  };
}

export interface AccountBalanceSummary {
  account: Account;
  nativeBalanceMinor: number;
  reportingBalanceMinor: number | null;
  missingRatePair?: string;
}

/**
 * Computes current account balances from opening balance + all linked transactions.
 * Transfers debit `accountId` and credit `toAccountId`.
 */
export function computeAccountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  reportingCurrency: CurrencyCode,
  rates: readonly ExchangeRate[]
): {
  items: AccountBalanceSummary[];
  totalReportingBalanceMinor: number;
  missingRatePairs: string[];
} {
  const balances = new Map<string, number>();
  for (const acc of accounts) {
    balances.set(acc.id, Math.round(acc.openingBalanceMinor));
  }

  for (const tx of transactions) {
    if (tx.type === 'income') {
      balances.set(tx.accountId, addMinor(balances.get(tx.accountId) ?? 0, tx.amountMinor));
    } else if (tx.type === 'expense') {
      balances.set(tx.accountId, subMinor(balances.get(tx.accountId) ?? 0, tx.amountMinor));
    } else if (tx.type === 'transfer') {
      balances.set(tx.accountId, subMinor(balances.get(tx.accountId) ?? 0, tx.amountMinor));
      if (tx.toAccountId) {
        const destAccount = accounts.find((a) => a.id === tx.toAccountId);
        let creditMinor = tx.amountMinor;
        if (destAccount && destAccount.currency !== tx.currency) {
          const conv = convertTransactionMinor(tx, destAccount.currency, rates);
          creditMinor = conv.ok ? conv.amountMinor : 0;
        }
        balances.set(tx.toAccountId, addMinor(balances.get(tx.toAccountId) ?? 0, creditMinor));
      }
    }
  }

  const missingSet = new Set<string>();
  let totalReportingBalanceMinor = 0;

  const items: AccountBalanceSummary[] = accounts.map((account) => {
    const nativeBalanceMinor = balances.get(account.id) ?? account.openingBalanceMinor;
    const conv = convertAmountMinor(nativeBalanceMinor, account.currency, reportingCurrency, rates);
    if (conv.ok) {
      if (!account.isArchived) {
        totalReportingBalanceMinor = addMinor(totalReportingBalanceMinor, conv.amountMinor);
      }
      return {
        account,
        nativeBalanceMinor,
        reportingBalanceMinor: conv.amountMinor,
      };
    }
    if (conv.missingPair) missingSet.add(conv.missingPair);
    return {
      account,
      nativeBalanceMinor,
      reportingBalanceMinor: null,
      missingRatePair: conv.missingPair,
    };
  });

  return {
    items,
    totalReportingBalanceMinor,
    missingRatePairs: Array.from(missingSet),
  };
}

export interface PeriodMetrics {
  revenueMinor: number;
  expensesMinor: number;
  netIncomeMinor: number;
  profitMarginPercent: number | null;
  prevRevenueMinor: number;
  prevExpensesMinor: number;
  prevNetIncomeMinor: number;
  revenueChangePercent: number | null;
  expensesChangePercent: number | null;
  netIncomeChangePercent: number | null;
  unconvertedTransactionCount: number;
  missingRatePairs: string[];
}

/**
 * Cash-basis period metrics strictly excluding `transfer` transactions
 * so internal account movements never inflate revenue or expenses.
 */
export function computePeriodMetrics(
  transactions: readonly Transaction[],
  reportingCurrency: CurrencyCode,
  rates: readonly ExchangeRate[],
  bounds: DateBounds
): PeriodMetrics {
  let revenueMinor = 0;
  let expensesMinor = 0;
  let prevRevenueMinor = 0;
  let prevExpensesMinor = 0;
  let unconvertedTransactionCount = 0;
  const missingPairs = new Set<string>();

  for (const tx of transactions) {
    if (tx.type === 'transfer') continue;

    const inCurrent = tx.date >= bounds.startDate && tx.date <= bounds.endDate;
    const inPrev = tx.date >= bounds.prevStartDate && tx.date <= bounds.prevEndDate;
    if (!inCurrent && !inPrev) continue;

    const conv = convertTransactionMinor(tx, reportingCurrency, rates);
    if (!conv.ok) {
      if (inCurrent) {
        unconvertedTransactionCount += 1;
        if (conv.missingPair) missingPairs.add(conv.missingPair);
      }
      continue;
    }

    if (inCurrent) {
      if (tx.type === 'income') revenueMinor = addMinor(revenueMinor, conv.amountMinor);
      else expensesMinor = addMinor(expensesMinor, conv.amountMinor);
    } else if (inPrev) {
      if (tx.type === 'income') prevRevenueMinor = addMinor(prevRevenueMinor, conv.amountMinor);
      else prevExpensesMinor = addMinor(prevExpensesMinor, conv.amountMinor);
    }
  }

  const netIncomeMinor = subMinor(revenueMinor, expensesMinor);
  const prevNetIncomeMinor = subMinor(prevRevenueMinor, prevExpensesMinor);
  const profitMarginPercent =
    revenueMinor > 0 ? calculatePercent(netIncomeMinor, revenueMinor) : null;

  return {
    revenueMinor,
    expensesMinor,
    netIncomeMinor,
    profitMarginPercent,
    prevRevenueMinor,
    prevExpensesMinor,
    prevNetIncomeMinor,
    revenueChangePercent: calculatePercentChange(revenueMinor, prevRevenueMinor),
    expensesChangePercent: calculatePercentChange(expensesMinor, prevExpensesMinor),
    netIncomeChangePercent: calculatePercentChange(netIncomeMinor, prevNetIncomeMinor),
    unconvertedTransactionCount,
    missingRatePairs: Array.from(missingPairs),
  };
}

export interface InvoiceComputedSummary {
  subtotalMinor: number;
  discountMinor: number;
  taxableMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  status: InvoiceStatus;
}

/**
 * Deterministic invoice arithmetic in integer minor units + derived status.
 * Overdue is derived automatically when `today > dueDate` and `outstandingMinor > 0`
 * on non-draft, non-cancelled invoices.
 */
export function computeInvoiceSummary(
  invoice: Invoice,
  today = '2026-12-12'
): InvoiceComputedSummary {
  const lineTotals = invoice.lineItems.map((item) =>
    multiplyMinor(item.unitPriceMinor, item.quantity)
  );
  const subtotalMinor = sumMinor(lineTotals);
  const discountMinor = Math.min(subtotalMinor, Math.max(0, Math.round(invoice.discountMinor)));
  const taxableMinor = Math.max(0, subMinor(subtotalMinor, discountMinor));
  const taxMinor = multiplyMinor(taxableMinor, invoice.taxRatePercent / 100);
  const totalMinor = addMinor(taxableMinor, taxMinor);
  const paidMinor = sumMinor(invoice.payments.map((p) => p.amountMinor));
  const outstandingMinor = Math.max(0, subMinor(totalMinor, paidMinor));

  let status: InvoiceStatus;
  if (invoice.isCancelled) {
    status = 'cancelled';
  } else if (invoice.isDraft) {
    status = 'draft';
  } else if (outstandingMinor === 0 && totalMinor >= 0) {
    status = 'paid';
  } else if (today > invoice.dueDate && outstandingMinor > 0) {
    status = 'overdue';
  } else if (paidMinor > 0) {
    status = 'partially_paid';
  } else {
    status = 'unpaid';
  }

  return {
    subtotalMinor,
    discountMinor,
    taxableMinor,
    taxMinor,
    totalMinor,
    paidMinor,
    outstandingMinor,
    status,
  };
}

export function validateInvoicePayment(
  invoice: Invoice,
  amountMinor: number,
  reference: string,
  today = '2026-12-12'
): { valid: true } | { valid: false; reason: string } {
  const summary = computeInvoiceSummary(invoice, today);
  if (invoice.isCancelled) {
    return { valid: false, reason: 'Cannot record payment on a cancelled invoice.' };
  }
  if (invoice.isDraft) {
    return { valid: false, reason: 'Finalize the draft invoice before recording a payment.' };
  }
  if (summary.outstandingMinor <= 0) {
    return { valid: false, reason: 'This invoice is already fully paid.' };
  }
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return { valid: false, reason: 'Payment amount must be greater than zero.' };
  }
  if (Math.round(amountMinor) > summary.outstandingMinor) {
    return {
      valid: false,
      reason: `Payment exceeds outstanding balance (${formatCurrency(summary.outstandingMinor, invoice.currency)}).`,
    };
  }
  const normalizedRef = reference.trim().toLowerCase();
  const duplicateRef = invoice.payments.some(
    (p) => p.reference.trim().toLowerCase() === normalizedRef
  );
  if (duplicateRef) {
    return {
      valid: false,
      reason: `A payment with reference "${reference.trim()}" already exists on this invoice.`,
    };
  }
  return { valid: true };
}

export interface BudgetStatus {
  budget: Budget;
  categoryName: string;
  categoryColor: string;
  allocatedMinor: number;
  actualMinor: number;
  remainingMinor: number;
  utilizationPercent: number | null;
  status: 'healthy' | 'warning' | 'exceeded' | 'unbudgeted';
}

export function computeBudgetStatuses(
  budgets: readonly Budget[],
  transactions: readonly Transaction[],
  categories: readonly Category[],
  month: string,
  reportingCurrency: CurrencyCode,
  rates: readonly ExchangeRate[]
): BudgetStatus[] {
  const monthBudgets = budgets.filter((b) => b.month === month);
  const spendByCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.categoryId) continue;
    if (!tx.date.startsWith(month)) continue;
    const conv = convertTransactionMinor(tx, reportingCurrency, rates);
    if (!conv.ok) continue;
    spendByCategory.set(
      tx.categoryId,
      addMinor(spendByCategory.get(tx.categoryId) ?? 0, conv.amountMinor)
    );
  }

  return monthBudgets.map((budget) => {
    const cat = categories.find((c) => c.id === budget.categoryId);
    const allocConv = convertAmountMinor(
      budget.allocatedMinor,
      budget.currency,
      reportingCurrency,
      rates
    );
    const allocatedMinor = allocConv.ok ? allocConv.amountMinor : budget.allocatedMinor;
    const actualMinor = spendByCategory.get(budget.categoryId) ?? 0;
    const remainingMinor = subMinor(allocatedMinor, actualMinor);
    const utilizationPercent =
      allocatedMinor > 0 ? calculatePercent(actualMinor, allocatedMinor) : null;

    let status: BudgetStatus['status'] = 'healthy';
    if (allocatedMinor === 0) {
      status = actualMinor > 0 ? 'exceeded' : 'unbudgeted';
    } else if (actualMinor > allocatedMinor) {
      status = 'exceeded';
    } else if (utilizationPercent !== null && utilizationPercent >= 80) {
      status = 'warning';
    }

    return {
      budget,
      categoryName: cat?.name ?? 'Uncategorized',
      categoryColor: cat?.color ?? '#64748B',
      allocatedMinor,
      actualMinor,
      remainingMinor,
      utilizationPercent,
      status,
    };
  });
}

const FREQUENCY_MONTHLY_FACTOR: Record<BillingFrequency, number> = {
  weekly: 52 / 12,
  monthly: 1,
  quarterly: 1 / 3,
  yearly: 1 / 12,
};

const FREQUENCY_ANNUAL_FACTOR: Record<BillingFrequency, number> = {
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  yearly: 1,
};

export function normalizeSubscriptionCost(
  amountMinor: number,
  frequency: BillingFrequency
): { monthlyMinor: number; annualMinor: number } {
  return {
    monthlyMinor: multiplyMinor(amountMinor, FREQUENCY_MONTHLY_FACTOR[frequency]),
    annualMinor: multiplyMinor(amountMinor, FREQUENCY_ANNUAL_FACTOR[frequency]),
  };
}

export interface MonthlyCashFlowPoint {
  month: string; // YYYY-MM
  label: string;
  inflowMinor: number;
  outflowMinor: number;
  netMinor: number;
  endingBalanceMinor: number;
  isProjected: boolean;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_SHORT[idx] ?? m} '${y.slice(2)}`;
}

export function computeMonthlyCashFlow(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  reportingCurrency: CurrencyCode,
  rates: readonly ExchangeRate[],
  monthsCount = 12,
  referenceDate = '2026-12-12'
): MonthlyCashFlowPoint[] {
  const ref = new Date(`${referenceDate}T00:00:00Z`);
  const monthKeys: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - i, 1));
    monthKeys.push(d.toISOString().slice(0, 7));
  }

  const openingTotal = sumMinor(
    accounts
      .filter((a) => !a.isArchived)
      .map((a) => {
        const conv = convertAmountMinor(a.openingBalanceMinor, a.currency, reportingCurrency, rates);
        return conv.ok ? conv.amountMinor : 0;
      })
  );

  // Sum historical activity prior to the first displayed month for accurate running balance
  const firstMonth = monthKeys[0];
  let runningBalance = openingTotal;

  for (const tx of transactions) {
    if (tx.type === 'transfer') continue;
    if (tx.date.slice(0, 7) < firstMonth) {
      const conv = convertTransactionMinor(tx, reportingCurrency, rates);
      if (!conv.ok) continue;
      runningBalance =
        tx.type === 'income'
          ? addMinor(runningBalance, conv.amountMinor)
          : subMinor(runningBalance, conv.amountMinor);
    }
  }

  return monthKeys.map((month) => {
    let inflowMinor = 0;
    let outflowMinor = 0;

    for (const tx of transactions) {
      if (tx.type === 'transfer') continue;
      if (!tx.date.startsWith(month)) continue;
      const conv = convertTransactionMinor(tx, reportingCurrency, rates);
      if (!conv.ok) continue;
      if (tx.type === 'income') inflowMinor = addMinor(inflowMinor, conv.amountMinor);
      else outflowMinor = addMinor(outflowMinor, conv.amountMinor);
    }

    const netMinor = subMinor(inflowMinor, outflowMinor);
    runningBalance = addMinor(runningBalance, netMinor);

    return {
      month,
      label: formatMonthLabel(month),
      inflowMinor,
      outflowMinor,
      netMinor,
      endingBalanceMinor: runningBalance,
      isProjected: false,
    };
  });
}

/**
 * Deterministic 3-month projected cash flow based strictly on:
 * - Expected inflows from unpaid/partially paid/overdue invoices grouped by due month
 * - Scheduled outflows from active subscriptions projected on their billing cycle
 */
export function computeProjectedCashFlow(
  lastHistoricalBalanceMinor: number,
  invoices: readonly Invoice[],
  subscriptions: readonly Subscription[],
  reportingCurrency: CurrencyCode,
  rates: readonly ExchangeRate[],
  monthsAhead = 3,
  referenceDate = '2026-12-12'
): MonthlyCashFlowPoint[] {
  const ref = new Date(`${referenceDate}T00:00:00Z`);
  const futureMonths: string[] = [];
  for (let i = 1; i <= monthsAhead; i++) {
    const d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + i, 1));
    futureMonths.push(d.toISOString().slice(0, 7));
  }

  let runningBalance = lastHistoricalBalanceMinor;

  return futureMonths.map((month, idx) => {
    let expectedInflow = 0;
    let expectedOutflow = 0;

    // 1. Expected invoice receipts due in this month (or overdue pushed to next month)
    for (const inv of invoices) {
      const summary = computeInvoiceSummary(inv, referenceDate);
      if (summary.outstandingMinor <= 0 || summary.status === 'draft' || summary.status === 'cancelled') {
        continue;
      }
      const dueMonth = inv.dueDate.slice(0, 7);
      const matchesMonth =
        dueMonth === month || (idx === 0 && dueMonth <= referenceDate.slice(0, 7));
      if (matchesMonth) {
        const conv = convertAmountMinor(summary.outstandingMinor, inv.currency, reportingCurrency, rates);
        if (conv.ok) expectedInflow = addMinor(expectedInflow, conv.amountMinor);
      }
    }

    // 2. Scheduled active subscriptions
    for (const sub of subscriptions) {
      if (sub.status !== 'active') continue;
      const conv = convertAmountMinor(sub.amountMinor, sub.currency, reportingCurrency, rates);
      if (!conv.ok) continue;

      if (sub.frequency === 'monthly' || sub.frequency === 'weekly') {
        const norm = normalizeSubscriptionCost(conv.amountMinor, sub.frequency);
        expectedOutflow = addMinor(expectedOutflow, norm.monthlyMinor);
      } else if (sub.frequency === 'quarterly') {
        const nextMonth = sub.nextBillingDate.slice(0, 7);
        const targetIndex = futureMonths.indexOf(nextMonth);
        if (targetIndex === idx || (targetIndex === -1 && idx === 2)) {
          expectedOutflow = addMinor(expectedOutflow, conv.amountMinor);
        }
      } else if (sub.frequency === 'yearly') {
        if (sub.nextBillingDate.slice(0, 7) === month) {
          expectedOutflow = addMinor(expectedOutflow, conv.amountMinor);
        }
      }
    }

    const netMinor = subMinor(expectedInflow, expectedOutflow);
    runningBalance = addMinor(runningBalance, netMinor);

    return {
      month,
      label: formatMonthLabel(month),
      inflowMinor: expectedInflow,
      outflowMinor: expectedOutflow,
      netMinor,
      endingBalanceMinor: runningBalance,
      isProjected: true,
    };
  });
}

export interface FinancialObservation {
  id: string;
  severity: 'info' | 'warning' | 'critical' | 'positive';
  title: string;
  detail: string;
  route: string;
}

export function computeRuleBasedObservations(params: {
  metrics: PeriodMetrics;
  invoices: readonly Invoice[];
  budgets: readonly BudgetStatus[];
  subscriptions: readonly Subscription[];
  reportingCurrency: CurrencyCode;
  rates: readonly ExchangeRate[];
  today?: string;
}): FinancialObservation[] {
  const { metrics, invoices, budgets, subscriptions, reportingCurrency, rates, today = '2026-12-12' } = params;
  const items: FinancialObservation[] = [];

  if (metrics.missingRatePairs.length > 0) {
    items.push({
      id: 'obs-fx-missing',
      severity: 'warning',
      title: 'Missing Manual Exchange Rates',
      detail: `${metrics.unconvertedTransactionCount} transaction(s) excluded from converted totals (${metrics.missingRatePairs.join(', ')}). Configure rates in Settings.`,
      route: '/settings',
    });
  }

  const overdueInvoices = invoices.filter(
    (inv) => computeInvoiceSummary(inv, today).status === 'overdue'
  );
  if (overdueInvoices.length > 0) {
    const overdueTotal = sumMinor(
      overdueInvoices.map((inv) => {
        const s = computeInvoiceSummary(inv, today);
        const conv = convertAmountMinor(s.outstandingMinor, inv.currency, reportingCurrency, rates);
        return conv.ok ? conv.amountMinor : 0;
      })
    );
    items.push({
      id: 'obs-overdue-inv',
      severity: 'critical',
      title: `${overdueInvoices.length} Overdue Invoice${overdueInvoices.length > 1 ? 's' : ''}`,
      detail: `${formatCurrency(overdueTotal, reportingCurrency)} in past-due receivables needs follow-up.`,
      route: '/invoices',
    });
  }

  const exceededBudgets = budgets.filter((b) => b.status === 'exceeded');
  const warningBudgets = budgets.filter((b) => b.status === 'warning');
  if (exceededBudgets.length > 0) {
    items.push({
      id: 'obs-budget-exceeded',
      severity: 'critical',
      title: `${exceededBudgets.length} Budget Categor${exceededBudgets.length > 1 ? 'ies' : 'y'} Exceeded`,
      detail: `${exceededBudgets.map((b) => b.categoryName).join(', ')} surpassed monthly allocation.`,
      route: '/budgets',
    });
  } else if (warningBudgets.length > 0) {
    items.push({
      id: 'obs-budget-warn',
      severity: 'warning',
      title: `${warningBudgets.length} Budget Approaching Limit`,
      detail: `${warningBudgets.map((b) => b.categoryName).join(', ')} at 80%+ utilization.`,
      route: '/budgets',
    });
  }

  // Upcoming renewals within 14 days
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const upcomingSubs = subscriptions.filter((sub) => {
    if (sub.status !== 'active') return false;
    const diffDays = (Date.parse(`${sub.nextBillingDate}T00:00:00Z`) - todayMs) / 86_400_000;
    return diffDays >= 0 && diffDays <= 14;
  });

  if (upcomingSubs.length > 0) {
    items.push({
      id: 'obs-renewals',
      severity: 'info',
      title: `${upcomingSubs.length} Subscription Renewal${upcomingSubs.length > 1 ? 's' : ''} Within 14 Days`,
      detail: `Upcoming: ${upcomingSubs.slice(0, 3).map((s) => s.name).join(', ')}.`,
      route: '/subscriptions',
    });
  }

  if (metrics.profitMarginPercent !== null) {
    items.push({
      id: 'obs-margin',
      severity: metrics.profitMarginPercent >= 20 ? 'positive' : 'info',
      title: `Operating Profit Margin at ${metrics.profitMarginPercent}%`,
      detail:
        metrics.profitMarginPercent >= 20
          ? 'Healthy cash-basis margin above 20% benchmark for consulting studios.'
          : 'Margin is below 20%; review software subscriptions and contractor spend.',
      route: '/reports',
    });
  }

  return items;
}

/**
 * Sanitizes a CSV cell against spreadsheet formula injection (OWASP CSV Injection).
 * Allows pure numeric literals (including negative numbers like -1250.00),
 * while prefixing potentially executable formula prefixes (=, +, -, @, tab, CR) with `'`.
 */
export function sanitizeCsvCell(val: string | number): string {
  if (typeof val === 'number') {
    return String(val);
  }
  const str = String(val ?? '');
  const trimmed = str.trimStart();
  const isPureNumeric = /^-?\d+(\.\d+)?$/.test(str.trim());
  if (!isPureNumeric && /^[=+\-@\t\r]/.test(trimmed)) {
    return `'${str}`;
  }
  return str;
}

/**
 * RFC-4180 compliant CSV serialization with formula-injection protection.
 */
export function buildCsvContent(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (val: string | number) => {
    const safe = sanitizeCsvCell(val);
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\r\n'
  );
}

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
