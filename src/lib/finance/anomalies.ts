import type {
  Category,
  CurrencyCode,
  ExchangeRate,
  Invoice,
  Subscription,
  Transaction,
} from '@/types/finance';
import type { BudgetStatus } from './calculations';
import { computeInvoiceSummary } from './calculations';
import { convertAmountMinor, convertTransactionMinor } from './currency';
import { addMinor, calculatePercent, formatCurrency, sumMinor } from './money';

export type AnomalySeverity = 'info' | 'warning' | 'critical';

export interface FinancialAnomaly {
  id: string;
  kind:
    | 'duplicate_tx'
    | 'large_expense_iqr'
    | 'category_spike'
    | 'subscription_spike'
    | 'budget_overrun'
    | 'overdue_concentration'
    | 'low_cash_reserve';
  severity: AnomalySeverity;
  title: string;
  explanation: string;
  supportingData: string;
  detectionMethod: string;
  recordIds: string[];
  route: string;
  suggestedAction: string;
  dismissed: boolean;
}

export interface AnomalyDetectionParams {
  transactions: readonly Transaction[];
  categories: readonly Category[];
  invoices: readonly Invoice[];
  budgets: readonly BudgetStatus[];
  subscriptions: readonly Subscription[];
  totalCashBalanceMinor: number;
  projectedShortfallDate: string | null;
  reportingCurrency: CurrencyCode;
  rates: readonly ExchangeRate[];
  dismissedIds?: readonly string[];
  referenceDate?: string;
}

function quantile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Lightweight statistical and rule-based anomaly detection.
 * Surfaces items requiring human review rather than claiming confirmed fraud.
 */
export function detectFinancialAnomalies(params: AnomalyDetectionParams): FinancialAnomaly[] {
  const {
    transactions,
    categories,
    invoices,
    budgets,
    subscriptions,
    totalCashBalanceMinor,
    projectedShortfallDate,
    reportingCurrency,
    rates,
    dismissedIds = [],
    referenceDate = '2026-12-12',
  } = params;

  const dismissedSet = new Set(dismissedIds);
  const alerts: FinancialAnomaly[] = [];
  const currentMonth = referenceDate.slice(0, 7);

  // Confirmed transactions up to referenceDate
  const confirmedTx = transactions.filter((t) => t.date <= referenceDate);

  // 1. Potential Duplicate Transactions (same type, account, amount within 3 days + matching merchant/desc)
  const nonTransfer = confirmedTx.filter((t) => t.type !== 'transfer');
  for (let i = 0; i < nonTransfer.length; i++) {
    const a = nonTransfer[i];
    const aMs = Date.parse(`${a.date}T00:00:00Z`);
    for (let j = i + 1; j < nonTransfer.length; j++) {
      const b = nonTransfer[j];
      if (a.type !== b.type || a.accountId !== b.accountId || a.amountMinor !== b.amountMinor) {
        continue;
      }
      const diffDays = Math.abs(aMs - Date.parse(`${b.date}T00:00:00Z`)) / 86_400_000;
      if (diffDays > 3) continue;
      const sameLabel =
        (a.merchant && b.merchant && a.merchant.toLowerCase() === b.merchant.toLowerCase()) ||
        a.description.trim().toLowerCase() === b.description.trim().toLowerCase();
      if (!sameLabel) continue;

      const pairId = `anom-dup-${[a.id, b.id].sort().join('-')}`;
      alerts.push({
        id: pairId,
        kind: 'duplicate_tx',
        severity: 'warning',
        title: 'Potential Duplicate Transaction',
        explanation: `Two matching ${a.type} entries for "${a.description}" of ${formatCurrency(
          a.amountMinor,
          a.currency
        )} appeared within ${Math.round(diffDays)} day(s) — verify whether both are intentional.`,
        supportingData: `${a.date} & ${b.date} · Same account & identical amount`,
        detectionMethod: 'Exact amount + account + 3-day proximity rule',
        recordIds: [a.id, b.id],
        route: '/transactions',
        suggestedAction: 'Review ledger entries and delete any accidental duplicate.',
        dismissed: dismissedSet.has(pairId),
      });
    }
  }

  // 2. Unusually Large Expenses via Interquartile Range (IQR) — requires >= 8 expenses
  const expenseEntries = confirmedTx
    .filter((t) => t.type === 'expense')
    .map((tx) => {
      const conv = convertTransactionMinor(tx, reportingCurrency, rates);
      return conv.ok ? { tx, amountMinor: conv.amountMinor } : null;
    })
    .filter((v): v is { tx: Transaction; amountMinor: number } => v !== null);

  if (expenseEntries.length >= 8) {
    const sorted = expenseEntries.map((e) => e.amountMinor).sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const median = quantile(sorted, 0.5);
    const upperFence = q3 + 1.5 * iqr;

    // Inspect recent 45 days for statistical outliers above IQR upper fence and 2x median
    const refMs = Date.parse(`${referenceDate}T00:00:00Z`);
    const recentOutliers = expenseEntries
      .filter((e) => {
        const ageDays = (refMs - Date.parse(`${e.tx.date}T00:00:00Z`)) / 86_400_000;
        return ageDays >= 0 && ageDays <= 45 && e.amountMinor > upperFence && e.amountMinor > median * 2;
      })
      .sort((a, b) => b.amountMinor - a.amountMinor)
      .slice(0, 2);

    for (const outlier of recentOutliers) {
      const id = `anom-iqr-${outlier.tx.id}`;
      alerts.push({
        id,
        kind: 'large_expense_iqr',
        severity: 'warning',
        title: `Unusually Large Expense: ${outlier.tx.merchant ?? outlier.tx.description}`,
        explanation: `Expense of ${formatCurrency(
          outlier.amountMinor,
          reportingCurrency
        )} exceeds the upper statistical fence (${formatCurrency(
          Math.round(upperFence),
          reportingCurrency
        )}) across your expense history. Item flagged for verification.`,
        supportingData: `Tx date ${outlier.tx.date} · Median expense ${formatCurrency(
          Math.round(median),
          reportingCurrency
        )}`,
        detectionMethod: 'Interquartile Range (Q3 + 1.5 × IQR, n >= 8)',
        recordIds: [outlier.tx.id],
        route: '/expenses',
        suggestedAction: 'Confirm invoice/receipt backing this disbursement.',
        dismissed: dismissedSet.has(id),
      });
    }
  }

  // 3. Sudden Category Expenditure Increase vs 3-month trailing moving average
  const prevMonths: string[] = [];
  const refObj = new Date(`${referenceDate}T00:00:00Z`);
  for (let i = 1; i <= 3; i++) {
    prevMonths.push(
      new Date(Date.UTC(refObj.getUTCFullYear(), refObj.getUTCMonth() - i, 1))
        .toISOString()
        .slice(0, 7)
    );
  }

  for (const cat of categories.filter((c) => c.kind === 'expense')) {
    const monthTotals = new Map<string, number>();
    for (const e of expenseEntries) {
      if (e.tx.categoryId !== cat.id) continue;
      const m = e.tx.date.slice(0, 7);
      monthTotals.set(m, addMinor(monthTotals.get(m) ?? 0, e.amountMinor));
    }
    const priorValues = prevMonths.map((m) => monthTotals.get(m) ?? 0).filter((v) => v > 0);
    if (priorValues.length < 3) continue; // Require 3 months historical baseline
    const currentTotal = monthTotals.get(currentMonth) ?? 0;
    const trailingAvg = Math.round(sumMinor(priorValues) / priorValues.length);
    if (trailingAvg <= 0 || currentTotal <= trailingAvg) continue;

    const pctJump = ((currentTotal - trailingAvg) / trailingAvg) * 100;
    if (pctJump >= 35) {
      const id = `anom-cat-spike-${cat.id}-${currentMonth}`;
      alerts.push({
        id,
        kind: 'category_spike',
        severity: pctJump >= 75 ? 'critical' : 'warning',
        title: `Spend Spike in ${cat.name} (+${pctJump.toFixed(0)}%)`,
        explanation: `${cat.name} spending in ${currentMonth} reached ${formatCurrency(
          currentTotal,
          reportingCurrency
        )}, compared to a 3-month trailing average of ${formatCurrency(
          trailingAvg,
          reportingCurrency
        )}.`,
        supportingData: `3-month avg: ${formatCurrency(trailingAvg, reportingCurrency)} → Current: ${formatCurrency(
          currentTotal,
          reportingCurrency
        )}`,
        detectionMethod: '3-Month Trailing Moving Average (>= 35% increase)',
        recordIds: [cat.id],
        route: '/expenses',
        suggestedAction: 'Inspect recent category charges to confirm one-off vs recurring shift.',
        dismissed: dismissedSet.has(id),
      });
    }
  }

  // 4. Unexpected Recurring Subscription Cost Changes (linked transactions vs scheduled amount)
  for (const sub of subscriptions.filter((s) => s.status === 'active')) {
    const linked = confirmedTx
      .filter((t) => t.subscriptionId === sub.id && t.type === 'expense')
      .sort((a, b) => b.date.localeCompare(a.date));
    if (linked.length === 0) continue;
    const latest = linked[0];
    if (latest.currency === sub.currency && latest.amountMinor !== sub.amountMinor) {
      const diffPct = Math.abs(latest.amountMinor - sub.amountMinor) / sub.amountMinor;
      if (diffPct >= 0.1) {
        const id = `anom-sub-drift-${sub.id}-${latest.id}`;
        alerts.push({
          id,
          kind: 'subscription_spike',
          severity: 'warning',
          title: `Subscription Charge Variance: ${sub.name}`,
          explanation: `Latest recorded charge (${formatCurrency(
            latest.amountMinor,
            latest.currency
          )}) differs from your scheduled plan (${formatCurrency(
            sub.amountMinor,
            sub.currency
          )}). Review for seat additions or price changes.`,
          supportingData: `Scheduled: ${formatCurrency(sub.amountMinor, sub.currency)} · Recorded: ${formatCurrency(
            latest.amountMinor,
            latest.currency
          )}`,
          detectionMethod: 'Scheduled vs Recorded Subscription Variance (>= 10%)',
          recordIds: [sub.id, latest.id],
          route: '/subscriptions',
          suggestedAction: 'Update subscription amount if plan pricing changed.',
          dismissed: dismissedSet.has(id),
        });
      }
    }
  }

  // 5. Budget Overspending
  for (const b of budgets) {
    if (b.status !== 'exceeded') continue;
    const id = `anom-budget-${b.budget.id}`;
    alerts.push({
      id,
      kind: 'budget_overrun',
      severity: 'critical',
      title: `Budget Exceeded: ${b.categoryName}`,
      explanation: `${b.categoryName} spent ${formatCurrency(
        b.actualMinor,
        reportingCurrency
      )} against a ${formatCurrency(b.allocatedMinor, reportingCurrency)} monthly budget.`,
      supportingData: `Overrun: ${formatCurrency(Math.abs(b.remainingMinor), reportingCurrency)} (${
        b.utilizationPercent ?? 'N/A'
      }% utilized)`,
      detectionMethod: 'Monthly Category Budget Threshold (> 100%)',
      recordIds: [b.budget.id],
      route: '/budgets',
      suggestedAction: 'Review category transactions or adjust monthly allocation.',
      dismissed: dismissedSet.has(id),
    });
  }

  // 6. Overdue Invoice Concentration
  let openReceivablesMinor = 0;
  let overdueMinor = 0;
  const overdueIds: string[] = [];

  for (const inv of invoices) {
    const s = computeInvoiceSummary(inv, referenceDate);
    if (s.status === 'draft' || s.status === 'cancelled' || s.outstandingMinor <= 0) continue;
    const conv = convertAmountMinor(s.outstandingMinor, inv.currency, reportingCurrency, rates);
    const amount = conv.ok ? conv.amountMinor : 0;
    openReceivablesMinor = addMinor(openReceivablesMinor, amount);
    if (s.status === 'overdue') {
      overdueMinor = addMinor(overdueMinor, amount);
      overdueIds.push(inv.id);
    }
  }

  const overdueShare = calculatePercent(overdueMinor, openReceivablesMinor);
  if (overdueIds.length >= 2 || (overdueShare !== null && overdueShare >= 25)) {
    const id = `anom-overdue-conc-${currentMonth}`;
    alerts.push({
      id,
      kind: 'overdue_concentration',
      severity: 'critical',
      title: `Overdue Invoice Concentration (${overdueShare ?? 100}% of Open AR)`,
      explanation: `${overdueIds.length} overdue invoice(s) total ${formatCurrency(
        overdueMinor,
        reportingCurrency
      )} out of ${formatCurrency(
        openReceivablesMinor,
        reportingCurrency
      )} in open receivables — review collections priority.`,
      supportingData: `${overdueIds.length} overdue invoice(s) · ${formatCurrency(
        overdueMinor,
        reportingCurrency
      )}`,
      detectionMethod: 'Receivables Aging Concentration (>= 2 overdue or >= 25% share)',
      recordIds: overdueIds,
      route: '/invoices',
      suggestedAction: 'Follow up with overdue customers or record pending settlements.',
      dismissed: dismissedSet.has(id),
    });
  }

  // 7. Low Cash Reserve / Projected Shortfall
  const recent3MonthBurns = prevMonths
    .map((m) =>
      sumMinor(expenseEntries.filter((e) => e.tx.date.startsWith(m)).map((e) => e.amountMinor))
    )
    .filter((v) => v > 0);
  const avgMonthlyBurn =
    recent3MonthBurns.length >= 3
      ? Math.round(sumMinor(recent3MonthBurns) / recent3MonthBurns.length)
      : 0;

  if (projectedShortfallDate || (avgMonthlyBurn > 0 && totalCashBalanceMinor < avgMonthlyBurn * 2)) {
    const id = `anom-cash-reserve-${currentMonth}`;
    alerts.push({
      id,
      kind: 'low_cash_reserve',
      severity: 'critical',
      title: projectedShortfallDate
        ? `Projected Cash Shortfall on ${projectedShortfallDate}`
        : 'Low Operating Cash Runway (< 2 Months Burn)',
      explanation: projectedShortfallDate
        ? `Under current base-case assumptions, projected cash dips below zero on ${projectedShortfallDate}.`
        : `Active cash (${formatCurrency(
            totalCashBalanceMinor,
            reportingCurrency
          )}) is under 2× your 3-month average monthly burn (${formatCurrency(
            avgMonthlyBurn,
            reportingCurrency
          )}).`,
      supportingData: `Cash: ${formatCurrency(totalCashBalanceMinor, reportingCurrency)} · Avg Burn: ${formatCurrency(
        avgMonthlyBurn,
        reportingCurrency
      )}/mo`,
      detectionMethod: '3-Month Average Burn & Base Cash Runway Check',
      recordIds: [],
      route: '/cash-flow',
      suggestedAction: 'Accelerate invoice collections or defer discretionary outflows.',
      dismissed: dismissedSet.has(id),
    });
  }

  // Sort critical first, then warning, then info
  const order: Record<AnomalySeverity, number> = { critical: 0, warning: 1, info: 2 };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]);
}
