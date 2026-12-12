import type {
  Account,
  CurrencyCode,
  ExchangeRate,
  Invoice,
  PlannedCashFlowItem,
  Subscription,
  Transaction,
} from '@/types/finance';
import { computeAccountBalances, computeInvoiceSummary, normalizeSubscriptionCost } from './calculations';
import { convertAmountMinor, convertTransactionMinor } from './currency';
import { addMinor, multiplyMinor, subMinor, sumMinor } from './money';

export type ForecastHorizonDays = 30 | 60 | 90;
export type ForecastScenario = 'optimistic' | 'base' | 'conservative';

export interface ForecastBucketPoint {
  date: string; // YYYY-MM-DD
  label: string;
  isProjected: boolean;
  confirmedBalanceMinor: number | null;
  optimisticBalanceMinor: number | null;
  baseBalanceMinor: number | null;
  conservativeBalanceMinor: number | null;
  baseInflowMinor: number;
  baseOutflowMinor: number;
}

export interface ScenarioSummary {
  scenario: ForecastScenario;
  label: string;
  endingBalanceMinor: number;
  totalInflowMinor: number;
  totalOutflowMinor: number;
  netMovementMinor: number;
  shortfallDate: string | null;
  assumptions: string[];
}

export interface CashFlowForecastResult {
  asOfDate: string;
  startingCashMinor: number;
  horizonDays: ForecastHorizonDays;
  conservativeDelayDays: number;
  series: ForecastBucketPoint[];
  scenarios: Record<ForecastScenario, ScenarioSummary>;
  historicalMonthlyAvgInflowMinor: number;
  historicalMonthlyAvgOutflowMinor: number;
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatShortDay(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m) - 1] ?? m} ${Number(d)}`;
}

/**
 * Deterministic 30/60/90-day multi-scenario cash flow forecasting.
 * - Starts from verified as-of-date cash balance (future-dated transactions excluded from confirmed starting cash).
 * - Combines expected open invoice receipts, scheduled active subscriptions,
 *   trailing 3-month operating averages (excluding invoice-linked & subscription-linked entries to avoid double counting),
 *   and user-defined planned inflows/outflows.
 */
export function computeCashFlowForecast(params: {
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  invoices: readonly Invoice[];
  subscriptions: readonly Subscription[];
  plannedItems?: readonly PlannedCashFlowItem[];
  reportingCurrency: CurrencyCode;
  rates: readonly ExchangeRate[];
  horizonDays?: ForecastHorizonDays;
  conservativeDelayDays?: number;
  asOfDate?: string;
}): CashFlowForecastResult {
  const {
    accounts,
    transactions,
    invoices,
    subscriptions,
    plannedItems = [],
    reportingCurrency,
    rates,
    horizonDays = 90,
    conservativeDelayDays = 21,
    asOfDate = '2026-12-12',
  } = params;

  // 1. Confirmed cash balance strictly as of `asOfDate`
  const confirmedTransactions = transactions.filter((t) => t.date <= asOfDate);
  const { totalReportingBalanceMinor: startingCashMinor } = computeAccountBalances(
    accounts,
    confirmedTransactions,
    reportingCurrency,
    rates
  );

  // 2. Trailing 3-month baseline recurring retainers & non-subscription operating expenses
  const refObj = new Date(`${asOfDate}T00:00:00Z`);
  const trailingMonths: string[] = [];
  for (let i = 1; i <= 3; i++) {
    trailingMonths.push(
      new Date(Date.UTC(refObj.getUTCFullYear(), refObj.getUTCMonth() - i, 1))
        .toISOString()
        .slice(0, 7)
    );
  }

  let trailingNonInvoiceInflow = 0;
  let trailingTotalInflow = 0;
  let trailingNonSubOutflow = 0;
  let trailingTotalOutflow = 0;

  for (const tx of confirmedTransactions) {
    if (tx.type === 'transfer') continue;
    const m = tx.date.slice(0, 7);
    if (!trailingMonths.includes(m)) continue;
    const conv = convertTransactionMinor(tx, reportingCurrency, rates);
    if (!conv.ok) continue;

    if (tx.type === 'income') {
      trailingTotalInflow = addMinor(trailingTotalInflow, conv.amountMinor);
      if (!tx.invoiceId) {
        trailingNonInvoiceInflow = addMinor(trailingNonInvoiceInflow, conv.amountMinor);
      }
    } else {
      trailingTotalOutflow = addMinor(trailingTotalOutflow, conv.amountMinor);
      if (!tx.subscriptionId) {
        trailingNonSubOutflow = addMinor(trailingNonSubOutflow, conv.amountMinor);
      }
    }
  }

  const historicalMonthlyAvgInflowMinor = Math.round(trailingTotalInflow / 3);
  const historicalMonthlyAvgOutflowMinor = Math.round(trailingTotalOutflow / 3);
  const baseRecurringInflowPerMonth = Math.round(trailingNonInvoiceInflow / 3);
  const baseOperatingOutflowPerMonth = Math.round(trailingNonSubOutflow / 3);

  // 3. Build 30-day historical anchor points (solid line) + 10-day forecast buckets (dashed lines)
  const historyPoints: ForecastBucketPoint[] = [];
  // Show 3 historical anchor snapshots (-30d, -15d, asOfDate) leading into the forecast
  const anchorOffsets = [-30, -15, 0];
  for (const offset of anchorOffsets) {
    const anchorDate = addDaysIso(asOfDate, offset);
    const txUpToAnchor = confirmedTransactions.filter((t) => t.date <= anchorDate);
    const bal = computeAccountBalances(accounts, txUpToAnchor, reportingCurrency, rates)
      .totalReportingBalanceMinor;

    historyPoints.push({
      date: anchorDate,
      label: offset === 0 ? 'Today' : formatShortDay(anchorDate),
      isProjected: false,
      confirmedBalanceMinor: bal,
      optimisticBalanceMinor: offset === 0 ? bal : null,
      baseBalanceMinor: offset === 0 ? bal : null,
      conservativeBalanceMinor: offset === 0 ? bal : null,
      baseInflowMinor: 0,
      baseOutflowMinor: 0,
    });
  }

  // Collect open invoice receipts
  const openInvoices = invoices
    .map((inv) => {
      const s = computeInvoiceSummary(inv, asOfDate);
      if (s.status === 'draft' || s.status === 'cancelled' || s.outstandingMinor <= 0) return null;
      const conv = convertAmountMinor(s.outstandingMinor, inv.currency, reportingCurrency, rates);
      if (!conv.ok) return null;
      // Base case collects overdue receivables within 10 days of asOfDate; on-time invoices on dueDate
      const baseExpectedDate = inv.dueDate <= asOfDate ? addDaysIso(asOfDate, 10) : inv.dueDate;
      return {
        amountMinor: conv.amountMinor,
        optimisticDate: inv.dueDate <= asOfDate ? addDaysIso(asOfDate, 5) : inv.dueDate,
        baseDate: baseExpectedDate,
        conservativeDate: addDaysIso(baseExpectedDate, conservativeDelayDays),
      };
    })
    .filter((v): v is NonNullable<typeof v> => v !== null);

  // Scheduled active subscription monthly run-rate
  const activeSubMonthlyMinor = sumMinor(
    subscriptions
      .filter((s) => s.status === 'active')
      .map((s) => {
        const norm = normalizeSubscriptionCost(s.amountMinor, s.frequency);
        const conv = convertAmountMinor(norm.monthlyMinor, s.currency, reportingCurrency, rates);
        return conv.ok ? conv.amountMinor : 0;
      })
  );

  // Planned user items converted
  const plannedConverted = plannedItems
    .map((p) => {
      const conv = convertAmountMinor(p.amountMinor, p.currency, reportingCurrency, rates);
      return conv.ok ? { ...p, convertedMinor: conv.amountMinor } : null;
    })
    .filter((v): v is NonNullable<typeof v> => v !== null);

  // Bucket future horizon into 10-day intervals (30d -> 3 buckets, 60d -> 6, 90d -> 9)
  const stepDays = 10;
  const steps = Math.max(1, Math.round(horizonDays / stepDays));

  const runBal: Record<ForecastScenario, number> = {
    optimistic: startingCashMinor,
    base: startingCashMinor,
    conservative: startingCashMinor,
  };
  const totals: Record<ForecastScenario, { inflow: number; outflow: number; shortfall: string | null }> = {
    optimistic: { inflow: 0, outflow: 0, shortfall: null },
    base: { inflow: 0, outflow: 0, shortfall: null },
    conservative: { inflow: 0, outflow: 0, shortfall: null },
  };

  const forecastPoints: ForecastBucketPoint[] = [];

  for (let i = 1; i <= steps; i++) {
    const winStart = addDaysIso(asOfDate, (i - 1) * stepDays + 1);
    const winEnd = addDaysIso(asOfDate, i * stepDays);

    // Pro-rated 10-day baseline recurring retainer & operating spend (stepDays / 30)
    const monthFraction = stepDays / 30;
    const baseRecIn = multiplyMinor(baseRecurringInflowPerMonth, monthFraction);
    const baseOpOut = multiplyMinor(baseOperatingOutflowPerMonth, monthFraction);
    const subOut = multiplyMinor(activeSubMonthlyMinor, monthFraction);

    // Scenario multipliers:
    // Optimistic: +10% retainer flow, -8% discretionary ops
    // Base: 1.0x retainer flow, 1.0x ops
    // Conservative: -12% retainer flow, +12% ops + delayed invoice collections
    const scenarioIn: Record<ForecastScenario, number> = {
      optimistic: multiplyMinor(baseRecIn, 1.1),
      base: baseRecIn,
      conservative: multiplyMinor(baseRecIn, 0.88),
    };
    const scenarioOut: Record<ForecastScenario, number> = {
      optimistic: addMinor(subOut, multiplyMinor(baseOpOut, 0.92)),
      base: addMinor(subOut, baseOpOut),
      conservative: addMinor(subOut, multiplyMinor(baseOpOut, 1.12)),
    };

    // Add open invoices landing in this 10-day bucket
    for (const inv of openInvoices) {
      if (inv.optimisticDate >= winStart && inv.optimisticDate <= winEnd) {
        scenarioIn.optimistic = addMinor(scenarioIn.optimistic, inv.amountMinor);
      }
      if (inv.baseDate >= winStart && inv.baseDate <= winEnd) {
        scenarioIn.base = addMinor(scenarioIn.base, inv.amountMinor);
      }
      if (inv.conservativeDate >= winStart && inv.conservativeDate <= winEnd) {
        scenarioIn.conservative = addMinor(scenarioIn.conservative, inv.amountMinor);
      }
    }

    // Add user-defined planned items landing in this 10-day bucket
    for (const p of plannedConverted) {
      if (p.expectedDate >= winStart && p.expectedDate <= winEnd) {
        if (p.type === 'inflow') {
          scenarioIn.optimistic = addMinor(scenarioIn.optimistic, p.convertedMinor);
          scenarioIn.base = addMinor(scenarioIn.base, p.convertedMinor);
          scenarioIn.conservative = addMinor(scenarioIn.conservative, multiplyMinor(p.convertedMinor, 0.85));
        } else {
          scenarioOut.optimistic = addMinor(scenarioOut.optimistic, p.convertedMinor);
          scenarioOut.base = addMinor(scenarioOut.base, p.convertedMinor);
          scenarioOut.conservative = addMinor(scenarioOut.conservative, p.convertedMinor);
        }
      }
    }

    (['optimistic', 'base', 'conservative'] as const).forEach((sc) => {
      totals[sc].inflow = addMinor(totals[sc].inflow, scenarioIn[sc]);
      totals[sc].outflow = addMinor(totals[sc].outflow, scenarioOut[sc]);
      runBal[sc] = addMinor(runBal[sc], subMinor(scenarioIn[sc], scenarioOut[sc]));
      if (runBal[sc] < 0 && totals[sc].shortfall === null) {
        totals[sc].shortfall = winEnd;
      }
    });

    forecastPoints.push({
      date: winEnd,
      label: formatShortDay(winEnd),
      isProjected: true,
      confirmedBalanceMinor: null,
      optimisticBalanceMinor: runBal.optimistic,
      baseBalanceMinor: runBal.base,
      conservativeBalanceMinor: runBal.conservative,
      baseInflowMinor: scenarioIn.base,
      baseOutflowMinor: scenarioOut.base,
    });
  }

  return {
    asOfDate,
    startingCashMinor,
    horizonDays,
    conservativeDelayDays,
    series: [...historyPoints, ...forecastPoints],
    historicalMonthlyAvgInflowMinor,
    historicalMonthlyAvgOutflowMinor,
    scenarios: {
      optimistic: {
        scenario: 'optimistic',
        label: 'Optimistic',
        endingBalanceMinor: runBal.optimistic,
        totalInflowMinor: totals.optimistic.inflow,
        totalOutflowMinor: totals.optimistic.outflow,
        netMovementMinor: subMinor(totals.optimistic.inflow, totals.optimistic.outflow),
        shortfallDate: totals.optimistic.shortfall,
        assumptions: [
          'Open invoices collect on due date (+5d for overdue)',
          '+10% recurring retainer velocity vs trailing 3M average',
          '-8% non-subscription operating expenses',
        ],
      },
      base: {
        scenario: 'base',
        label: 'Base Case',
        endingBalanceMinor: runBal.base,
        totalInflowMinor: totals.base.inflow,
        totalOutflowMinor: totals.base.outflow,
        netMovementMinor: subMinor(totals.base.inflow, totals.base.outflow),
        shortfallDate: totals.base.shortfall,
        assumptions: [
          'Open invoices collect on due date (+10d for overdue)',
          'Recurring non-invoice inflows match trailing 3M average',
          'Active subscriptions + trailing 3M operating expense rate',
        ],
      },
      conservative: {
        scenario: 'conservative',
        label: 'Conservative',
        endingBalanceMinor: runBal.conservative,
        totalInflowMinor: totals.conservative.inflow,
        totalOutflowMinor: totals.conservative.outflow,
        netMovementMinor: subMinor(totals.conservative.inflow, totals.conservative.outflow),
        shortfallDate: totals.conservative.shortfall,
        assumptions: [
          `Invoice collections delayed by +${conservativeDelayDays} days`,
          '-12% recurring retainer flow & 85% realization on planned inflows',
          '+12% buffer on operating expenses',
        ],
      },
    },
  };
}
