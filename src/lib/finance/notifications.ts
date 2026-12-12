import type {
  CurrencyCode,
  ExchangeRate,
  FinancialGoal,
  Invoice,
  NotificationPreferences,
  Subscription,
} from '@/types/finance';
import type { BudgetStatus } from './calculations';
import { computeInvoiceSummary } from './calculations';
import type { FinancialAnomaly } from './anomalies';
import { calculatePercent, formatCurrency } from './money';

export type NotificationKind =
  | 'overdue_invoice'
  | 'upcoming_invoice'
  | 'subscription_renewal'
  | 'budget_warning'
  | 'goal_milestone'
  | 'cash_shortfall'
  | 'anomaly';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  severity: 'info' | 'warning' | 'critical' | 'positive';
  title: string;
  message: string;
  route: string;
  read: boolean;
}

export function buildNotifications(params: {
  invoices: readonly Invoice[];
  subscriptions: readonly Subscription[];
  budgets: readonly BudgetStatus[];
  goals: readonly FinancialGoal[];
  anomalies: readonly FinancialAnomaly[];
  shortfallDate: string | null;
  preferences: NotificationPreferences;
  readIds?: readonly string[];
  reportingCurrency: CurrencyCode;
  rates: readonly ExchangeRate[];
  referenceDate?: string;
}): AppNotification[] {
  const {
    invoices,
    subscriptions,
    budgets,
    goals,
    anomalies,
    shortfallDate,
    preferences,
    readIds = [],
    reportingCurrency,
    referenceDate = '2026-12-12',
  } = params;

  const readSet = new Set(readIds);
  const list: AppNotification[] = [];
  const seen = new Set<string>();
  const refMs = Date.parse(`${referenceDate}T00:00:00Z`);

  const pushUnique = (item: Omit<AppNotification, 'read'>) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    list.push({ ...item, read: readSet.has(item.id) });
  };

  // 1. Overdue & Upcoming Invoice Deadlines
  if (preferences.overdueInvoices) {
    for (const inv of invoices) {
      const s = computeInvoiceSummary(inv, referenceDate);
      if (s.status === 'overdue') {
        pushUnique({
          id: `notif-inv-overdue-${inv.id}`,
          kind: 'overdue_invoice',
          severity: 'critical',
          title: `Overdue Invoice ${inv.invoiceNumber}`,
          message: `${formatCurrency(s.outstandingMinor, inv.currency)} past due since ${inv.dueDate}.`,
          route: '/invoices',
        });
      } else if (
        (s.status === 'unpaid' || s.status === 'partially_paid') &&
        s.outstandingMinor > 0
      ) {
        const diffDays = (Date.parse(`${inv.dueDate}T00:00:00Z`) - refMs) / 86_400_000;
        if (diffDays >= 0 && diffDays <= 7) {
          pushUnique({
            id: `notif-inv-due-${inv.id}`,
            kind: 'upcoming_invoice',
            severity: 'warning',
            title: `Invoice Due Soon: ${inv.invoiceNumber}`,
            message: `${formatCurrency(s.outstandingMinor, inv.currency)} due on ${inv.dueDate}.`,
            route: '/invoices',
          });
        }
      }
    }
  }

  // 2. Upcoming Subscription Renewals (<= 14 days)
  if (preferences.upcomingRenewals) {
    for (const sub of subscriptions) {
      if (sub.status !== 'active') continue;
      const diffDays = (Date.parse(`${sub.nextBillingDate}T00:00:00Z`) - refMs) / 86_400_000;
      if (diffDays >= 0 && diffDays <= 14) {
        pushUnique({
          id: `notif-sub-${sub.id}-${sub.nextBillingDate}`,
          kind: 'subscription_renewal',
          severity: 'info',
          title: `Upcoming Renewal: ${sub.name}`,
          message: `${formatCurrency(sub.amountMinor, sub.currency)} scheduled on ${sub.nextBillingDate}.`,
          route: '/subscriptions',
        });
      }
    }
  }

  // 3. Budget Warnings & Overruns
  if (preferences.budgetWarnings) {
    for (const b of budgets) {
      if (b.status === 'exceeded') {
        pushUnique({
          id: `notif-budget-over-${b.budget.id}`,
          kind: 'budget_warning',
          severity: 'critical',
          title: `Budget Exceeded: ${b.categoryName}`,
          message: `Spent ${formatCurrency(b.actualMinor, reportingCurrency)} vs ${formatCurrency(
            b.allocatedMinor,
            reportingCurrency
          )} allocated.`,
          route: '/budgets',
        });
      } else if (b.status === 'warning') {
        pushUnique({
          id: `notif-budget-warn-${b.budget.id}`,
          kind: 'budget_warning',
          severity: 'warning',
          title: `Budget Warning: ${b.categoryName}`,
          message: `${b.utilizationPercent ?? 0}% of monthly allocation used.`,
          route: '/budgets',
        });
      }
    }
  }

  // 4. Financial Goal Milestones (>= 75% or completed)
  for (const g of goals) {
    const pct = calculatePercent(g.currentAmountMinor, g.targetAmountMinor) ?? 0;
    if (pct >= 100) {
      pushUnique({
        id: `notif-goal-done-${g.id}`,
        kind: 'goal_milestone',
        severity: 'positive',
        title: `Goal Achieved: ${g.name}`,
        message: `Reached 100% of ${formatCurrency(g.targetAmountMinor, g.currency)} target.`,
        route: '/goals',
      });
    } else if (pct >= 75) {
      pushUnique({
        id: `notif-goal-75-${g.id}`,
        kind: 'goal_milestone',
        severity: 'info',
        title: `Milestone Reached (${pct.toFixed(0)}%): ${g.name}`,
        message: `${formatCurrency(g.currentAmountMinor, g.currency)} of ${formatCurrency(
          g.targetAmountMinor,
          g.currency
        )} funded.`,
        route: '/goals',
      });
    }
  }

  // 5. Cash Shortfall Risk
  if (shortfallDate) {
    pushUnique({
      id: `notif-shortfall-${shortfallDate}`,
      kind: 'cash_shortfall',
      severity: 'critical',
      title: `Projected Cash Shortfall`,
      message: `Base forecast projects negative cash around ${shortfallDate}.`,
      route: '/cash-flow',
    });
  }

  // 6. Active Statistical Anomalies (not covered by budget overrun)
  for (const a of anomalies) {
    if (a.dismissed || a.kind === 'budget_overrun' || a.kind === 'low_cash_reserve') continue;
    pushUnique({
      id: `notif-${a.id}`,
      kind: 'anomaly',
      severity: a.severity,
      title: a.title,
      message: a.supportingData,
      route: '/ai-insights',
    });
  }

  const order: Record<AppNotification['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
    positive: 3,
  };
  return list.sort((a, b) => order[a.severity] - order[b.severity]);
}
