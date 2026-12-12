import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileClock,
  Percent,
  ArrowUpRight,
  ArrowDownRight,
  Info,
  AlertTriangle,
  CheckCircle2,
  Repeat,
  Landmark,
  Target,
  ChevronRight,
  Plus,
  FileText,
  Sparkles,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { motion } from 'motion/react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Tooltip } from '@/components/ui/Tooltip';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { TransactionModal } from '@/components/transactions/TransactionModal';
import {
  addMinor,
  calculatePercent,
  formatCurrency,
  formatDisplayDate,
  fromMinorUnits,
  sumMinor,
} from '@/lib/finance/money';
import { convertAmountMinor, convertTransactionMinor } from '@/lib/finance/currency';
import { computeInvoiceSummary } from '@/lib/finance/calculations';
import type { DateRangePreset } from '@/types/finance';
import { cn } from '@/lib/utils';

const Sparkline: React.FC<{ data: { v: number }[]; color: string }> = ({ data, color }) => (
  <div className="hidden sm:block h-8 w-16 shrink-0">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <Line
          type="monotone"
          dataKey="v"
          stroke={color}
          strokeWidth={1.75}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

export const DashboardPage: React.FC = () => {
  const {
    db,
    datePreset,
    setDateRange,
    dateBounds,
    referenceDate,
    accountBalances,
    periodMetrics,
    monthlyCashFlow,
    currentMonthBudgets,
    observations,
    anomalies,
    baseForecast90d,
  } = useApp();

  const [quickTxType, setQuickTxType] = useState<'income' | 'expense' | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<{ Revenue?: boolean; Expenses?: boolean }>({});

  const currency = db?.settings.reportingCurrency ?? 'INR';
  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const invoiceStats = useMemo(() => {
    if (!db) return { totalOutstandingMinor: 0, overdueList: [], openCount: 0 };
    let totalOutstandingMinor = 0;
    let openCount = 0;
    const overdueList: {
      id: string;
      invoiceNumber: string;
      customerName: string;
      dueDate: string;
      outstandingMinor: number;
      currency: typeof currency;
    }[] = [];

    for (const inv of db.invoices) {
      const s = computeInvoiceSummary(inv, referenceDate);
      if (s.status === 'draft' || s.status === 'cancelled' || s.outstandingMinor <= 0) continue;
      openCount += 1;
      const conv = convertAmountMinor(s.outstandingMinor, inv.currency, currency, db.exchangeRates);
      if (conv.ok) {
        totalOutstandingMinor = addMinor(totalOutstandingMinor, conv.amountMinor);
      }
      if (s.status === 'overdue') {
        const cust = db.customers.find((c) => c.id === inv.customerId);
        overdueList.push({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: cust?.company ?? 'Client',
          dueDate: inv.dueDate,
          outstandingMinor: s.outstandingMinor,
          currency: inv.currency,
        });
      }
    }
    return { totalOutstandingMinor, overdueList, openCount };
  }, [db, currency, referenceDate]);

  const expenseBreakdown = useMemo(() => {
    if (!db) return [];
    const totals = new Map<string, number>();
    for (const tx of db.transactions) {
      if (tx.type !== 'expense' || !tx.categoryId) continue;
      if (tx.date < dateBounds.startDate || tx.date > dateBounds.endDate) continue;
      const conv = convertTransactionMinor(tx, currency, db.exchangeRates);
      if (!conv.ok) continue;
      totals.set(tx.categoryId, addMinor(totals.get(tx.categoryId) ?? 0, conv.amountMinor));
    }

    const grand = sumMinor(Array.from(totals.values()));
    return Array.from(totals.entries())
      .map(([catId, amountMinor]) => {
        const cat = db.categories.find((c) => c.id === catId);
        return {
          name: cat?.name ?? 'Other',
          value: fromMinorUnits(amountMinor),
          amountMinor,
          color: cat?.color ?? '#64748B',
          share: calculatePercent(amountMinor, grand) ?? 0,
        };
      })
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }, [db, dateBounds, currency]);

  const chartSeries = useMemo(
    () =>
      monthlyCashFlow.map((pt) => ({
        month: pt.label,
        Revenue: fromMinorUnits(pt.inflowMinor),
        Expenses: fromMinorUnits(pt.outflowMinor),
        Net: fromMinorUnits(pt.netMinor),
        Balance: fromMinorUnits(pt.endingBalanceMinor),
      })),
    [monthlyCashFlow]
  );

  const revenueSpark = chartSeries.slice(-6).map((c) => ({ v: c.Revenue }));
  const expenseSpark = chartSeries.slice(-6).map((c) => ({ v: c.Expenses }));
  const netSpark = chartSeries.slice(-6).map((c) => ({ v: c.Net }));
  const balanceSpark = chartSeries.slice(-6).map((c) => ({ v: c.Balance }));

  const recentTransactions = useMemo(() => (db?.transactions ?? []).slice(0, 6), [db]);

  const upcomingRenewals = useMemo(() => {
    if (!db) return [];
    return db.subscriptions
      .filter((s) => s.status === 'active')
      .sort((a, b) => a.nextBillingDate.localeCompare(b.nextBillingDate))
      .slice(0, 5);
  }, [db]);

  // Transparent rule-based Financial Health Overview
  const healthSummary = useMemo(() => {
    const activeAlerts = anomalies.filter((a) => !a.dismissed);
    const criticalCount = activeAlerts.filter((a) => a.severity === 'critical').length;
    const positiveMargin = (periodMetrics.profitMarginPercent ?? 0) >= 20;
    const noShortfall = !baseForecast90d?.scenarios.base.shortfallDate;

    let label = 'Strong';
    let variant: 'positive' | 'warning' | 'negative' = 'positive';
    if (criticalCount >= 2 || !noShortfall) {
      label = 'Attention Needed';
      variant = 'warning';
    } else if (periodMetrics.netIncomeMinor < 0) {
      label = 'At Risk';
      variant = 'negative';
    }

    return {
      label,
      variant,
      activeAlertCount: activeAlerts.length,
      positiveMargin,
      noShortfall,
    };
  }, [anomalies, periodMetrics, baseForecast90d]);

  if (!db) return null;

  const formatCompact = (minor: number) =>
    formatCurrency(minor, currency, { compact: true });

  const renderDeltaBadge = (pct: number | null, invertGood = false) => {
    if (pct === null) {
      return <span className="text-[11px] text-[var(--text-muted)]">No prior baseline</span>;
    }
    const isUp = pct >= 0;
    const isGood = invertGood ? !isUp : isUp;
    return (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums',
          isGood ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
        )}
      >
        {isUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {Math.abs(pct).toFixed(1)}% vs prior
      </span>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      {/* Dashboard Heading + Mobile Reporting Period + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Dashboard
            </h1>
            <Badge variant={healthSummary.variant}>
              Health: {healthSummary.label}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {db.settings.businessName} · Cash-basis overview for {dateBounds.label} ({dateBounds.startDate} to {dateBounds.endDate})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile-accessible reporting period selector */}
          <div className="relative md:hidden flex items-center">
            <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <select
              aria-label="Mobile reporting period"
              value={datePreset}
              onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
              className="h-8.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-8 pr-6 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="this_month">This Month</option>
              <option value="last_3_months">Last 3 Months</option>
              <option value="last_6_months">Last 6 Months</option>
              <option value="this_year">Full Year 2026</option>
              <option value="all_time">All Time</option>
            </select>
          </div>

          <Button variant="outline" size="sm" onClick={() => setQuickTxType('expense')}>
            <Plus className="h-3.5 w-3.5" /> Expense
          </Button>
          <Button variant="outline" size="sm" onClick={() => setQuickTxType('income')}>
            <Plus className="h-3.5 w-3.5" /> Income
          </Button>
          <Link to="/invoices">
            <Button variant="secondary" size="sm">
              <FileText className="h-3.5 w-3.5" /> Invoices
            </Button>
          </Link>
          <Link to="/ai-insights">
            <Button size="sm">
              <Sparkles className="h-3.5 w-3.5" /> AI Insights
            </Button>
          </Link>
        </div>
      </div>

      {/* Top Missing FX Warning Banner if applicable */}
      {(periodMetrics.missingRatePairs.length > 0 || accountBalances.missingRatePairs.length > 0) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0" />
            <span>
              Some multi-currency records lack a manual exchange rate (
              {[...new Set([...periodMetrics.missingRatePairs, ...accountBalances.missingRatePairs])].join(', ')}
              ) and are excluded from converted totals.
            </span>
          </div>
          <Link to="/settings" className="font-semibold text-[var(--warning)] hover:underline shrink-0">
            Configure Rates
          </Link>
        </div>
      )}

      {/* 6 Primary KPI Cards (2-col compact mobile, 3-col laptop, 6-col wide desktop) */}
      <section
        aria-label="Key financial metrics"
        className="grid grid-cols-2 max-[359px]:grid-cols-1 xl:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-4"
      >
        {/* 1. Total Cash Balance */}
        <Card hoverable spotlight className="p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] min-w-0">
              <Wallet className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
              <span className="truncate">Total Cash</span>
              <Tooltip content="Combined balance across all active financial accounts converted to reporting currency.">
                <Info className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
              </Tooltip>
            </div>
            <Sparkline data={balanceSpark} color="#10B981" />
          </div>
          <div>
            <p className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={accountBalances.totalReportingBalanceMinor} formatter={formatCompact} />
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)] truncate">
              {formatCurrency(accountBalances.totalReportingBalanceMinor, currency)}
            </p>
          </div>
        </Card>

        {/* 2. Total Revenue */}
        <Card hoverable spotlight className="p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] min-w-0">
              <TrendingUp className="h-3.5 w-3.5 text-[var(--positive)] shrink-0" />
              <span className="truncate">Revenue</span>
              <Tooltip content="Cash-basis income received in the selected period. Excludes internal transfers.">
                <Info className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
              </Tooltip>
            </div>
            <Sparkline data={revenueSpark} color="#34D399" />
          </div>
          <div>
            <p className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={periodMetrics.revenueMinor} formatter={formatCompact} />
            </p>
            <div className="mt-0.5">{renderDeltaBadge(periodMetrics.revenueChangePercent)}</div>
          </div>
        </Card>

        {/* 3. Total Expenses */}
        <Card hoverable spotlight className="p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] min-w-0">
              <TrendingDown className="h-3.5 w-3.5 text-[var(--negative)] shrink-0" />
              <span className="truncate">Expenses</span>
              <Tooltip content="Cash-basis operating expenses in the selected period. Excludes transfers.">
                <Info className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
              </Tooltip>
            </div>
            <Sparkline data={expenseSpark} color="#F87171" />
          </div>
          <div>
            <p className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={periodMetrics.expensesMinor} formatter={formatCompact} />
            </p>
            <div className="mt-0.5">{renderDeltaBadge(periodMetrics.expensesChangePercent, true)}</div>
          </div>
        </Card>

        {/* 4. Net Income */}
        <Card hoverable spotlight className="p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] min-w-0">
              <DollarSign className="h-3.5 w-3.5 text-[var(--accent-secondary)] shrink-0" />
              <span className="truncate">Net Income</span>
              <Tooltip content="Total cash-basis revenue minus total operating expenses.">
                <Info className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
              </Tooltip>
            </div>
            <Sparkline
              data={netSpark}
              color={periodMetrics.netIncomeMinor >= 0 ? '#10B981' : '#F87171'}
            />
          </div>
          <div>
            <p
              className={cn(
                'text-lg sm:text-xl font-semibold tracking-tight tabular-nums',
                periodMetrics.netIncomeMinor >= 0
                  ? 'text-[var(--positive)]'
                  : 'text-[var(--negative)]'
              )}
            >
              <AnimatedNumber value={periodMetrics.netIncomeMinor} formatter={formatCompact} />
            </p>
            <div className="mt-0.5">{renderDeltaBadge(periodMetrics.netIncomeChangePercent)}</div>
          </div>
        </Card>

        {/* 5. Outstanding Invoices */}
        <Card hoverable spotlight className="p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] min-w-0">
              <FileClock className="h-3.5 w-3.5 text-[var(--warning)] shrink-0" />
              <span className="truncate">Outstanding AR</span>
              <Tooltip content="Unpaid balance across issued non-cancelled invoices (not yet recognized as cash revenue).">
                <Info className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
              </Tooltip>
            </div>
          </div>
          <div>
            <p className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={invoiceStats.totalOutstandingMinor} formatter={formatCompact} />
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {invoiceStats.openCount} open · {invoiceStats.overdueList.length} overdue
            </p>
          </div>
        </Card>

        {/* 6. Profit Margin */}
        <Card hoverable spotlight className="p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] min-w-0">
              <Percent className="h-3.5 w-3.5 text-[var(--info)] shrink-0" />
              <span className="truncate">Profit Margin</span>
              <Tooltip content="Net income divided by total cash-basis revenue for the selected reporting period.">
                <Info className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
              </Tooltip>
            </div>
          </div>
          <div>
            <p className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {periodMetrics.profitMarginPercent !== null
                ? `${periodMetrics.profitMarginPercent.toFixed(1)}%`
                : 'N/A'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Cash-basis margin
            </p>
          </div>
        </Card>
      </section>

      {/* Primary Charts Row: Revenue vs Expenses + Cash Flow Balance Trend */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Revenue vs Expenses</CardTitle>
              <CardDescription>Click legend items to toggle series ({currency})</CardDescription>
            </div>
            <Badge variant="neutral">Trailing 12M</Badge>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F87171" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#F87171" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                  tickFormatter={(v) => formatCurrency(Math.round(v * 100), currency, { compact: true })}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => formatCurrency(Math.round(value * 100), currency)}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', cursor: 'pointer' }}
                  onClick={(entry) => {
                    const key = entry.dataKey as 'Revenue' | 'Expenses';
                    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
                  }}
                />
                <Area
                  hide={hiddenSeries.Revenue}
                  type="monotone"
                  dataKey="Revenue"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#revGrad)"
                />
                <Area
                  hide={hiddenSeries.Expenses}
                  type="monotone"
                  dataKey="Expenses"
                  stroke="#F87171"
                  strokeWidth={2}
                  fill="url(#expGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Cash Reserve Trajectory</CardTitle>
              <CardDescription>Cumulative ending cash balance across months</CardDescription>
            </div>
            <Link to="/cash-flow" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Forecast →
            </Link>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                  tickFormatter={(v) => formatCurrency(Math.round(v * 100), currency, { compact: true })}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => formatCurrency(Math.round(value * 100), currency)}
                />
                <Area type="monotone" dataKey="Balance" stroke="#38BDF8" strokeWidth={2} fill="url(#balGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </section>

      {/* Secondary Charts Row: Monthly Net Income Bar + Expense Breakdown Donut + Account Balances */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Monthly Net Income</CardTitle>
              <CardDescription>Operating surplus or deficit per month</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                  tickFormatter={(v) => formatCurrency(Math.round(v * 100), currency, { compact: true })}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => formatCurrency(Math.round(value * 100), currency)}
                />
                <Bar dataKey="Net" radius={[4, 4, 0, 0]}>
                  {chartSeries.map((entry, idx) => (
                    <Cell key={idx} fill={entry.Net >= 0 ? '#10B981' : '#F87171'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Expense Breakdown</CardTitle>
              <CardDescription>{dateBounds.label}</CardDescription>
            </div>
            <Link to="/expenses" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Details →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseBreakdown}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={66}
                    paddingAngle={2}
                  >
                    {expenseBreakdown.map((item, idx) => (
                      <Cell key={idx} fill={item.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    formatter={(value: number) => formatCurrency(Math.round(value * 100), currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
              {expenseBreakdown.slice(0, 6).map((item) => (
                <div key={item.name} className="flex items-center justify-between gap-2 text-xs" title={item.name}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="text-[var(--text-secondary)] leading-snug">{item.name}</span>
                  </div>
                  <span className="font-medium tabular-nums text-[var(--text-primary)] shrink-0">
                    {item.share.toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Account Balances</CardTitle>
              <CardDescription>Active treasury accounts</CardDescription>
            </div>
            <Link to="/accounts" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {accountBalances.items
              .filter((i) => !i.account.isArchived)
              .map((item) => (
                <div
                  key={item.account.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate flex items-center gap-1.5">
                      <Landmark className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
                      {item.account.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.account.institution} · {item.account.currency}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(item.nativeBalanceMinor, item.account.currency)}
                    </p>
                    {item.account.currency !== currency && item.reportingBalanceMinor !== null && (
                      <p className="text-[10.5px] tabular-nums text-[var(--text-muted)]">
                        ≈ {formatCurrency(item.reportingBalanceMinor, currency, { compact: true })}
                      </p>
                    )}
                  </div>
                </div>
              ))}
          </CardContent>
        </Card>
      </section>

      {/* Operational Widgets Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Transactions */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest ledger movements</CardDescription>
            </div>
            <Link to="/transactions" className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-0.5">
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            {recentTransactions.map((tx) => {
              const cat = db.categories.find((c) => c.id === tx.categoryId);
              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {tx.description}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {formatDisplayDate(tx.date, datePref)} · {tx.type === 'transfer' ? 'Internal Transfer' : cat?.name ?? 'Uncategorized'}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'text-xs font-semibold tabular-nums shrink-0',
                      tx.type === 'income'
                        ? 'text-[var(--positive)]'
                        : tx.type === 'expense'
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--info)]'
                    )}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {formatCurrency(tx.amountMinor, tx.currency)}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Budget Utilization & Warnings */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Dec 2026 Budgets</CardTitle>
              <CardDescription>Monthly category utilization</CardDescription>
            </div>
            <Link to="/budgets" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {currentMonthBudgets
              .slice()
              .sort((a, b) => (b.utilizationPercent ?? 0) - (a.utilizationPercent ?? 0))
              .slice(0, 5)
              .map((b) => (
                <div key={b.budget.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)] truncate">
                      {b.categoryName}
                    </span>
                    <span
                      className={cn(
                        'tabular-nums font-medium',
                        b.status === 'exceeded'
                          ? 'text-[var(--negative)]'
                          : b.status === 'warning'
                          ? 'text-[var(--warning)]'
                          : 'text-[var(--text-secondary)]'
                      )}
                    >
                      {b.utilizationPercent !== null ? `${b.utilizationPercent}%` : 'No budget'}
                    </span>
                  </div>
                  <ProgressBar
                    percentage={b.utilizationPercent ?? 0}
                    status={b.status === 'unbudgeted' ? 'info' : b.status}
                    height="sm"
                  />
                </div>
              ))}
          </CardContent>
        </Card>

        {/* Financial Health & Observations */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Financial Observations</CardTitle>
              <CardDescription>{healthSummary.activeAlertCount} active anomaly alerts</CardDescription>
            </div>
            <Link to="/ai-insights" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              AI Hub →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {observations.map((obs) => (
              <Link
                key={obs.id}
                to={obs.route}
                className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-2.5 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="flex items-start gap-2">
                  {obs.severity === 'positive' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--positive)] mt-0.5 shrink-0" />
                  ) : obs.severity === 'info' ? (
                    <Info className="h-3.5 w-3.5 text-[var(--info)] mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={cn(
                        'h-3.5 w-3.5 mt-0.5 shrink-0',
                        obs.severity === 'critical' ? 'text-[var(--negative)]' : 'text-[var(--warning)]'
                      )}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{obs.title}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                      {obs.detail}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* Bottom Row: Overdue Invoices, Upcoming Subscriptions, Financial Goals */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Overdue Invoices</CardTitle>
              <CardDescription>Past-due client receivables</CardDescription>
            </div>
            <Link to="/invoices" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Collect →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {invoiceStats.overdueList.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4 text-center">
                No overdue invoices. Great collections hygiene!
              </p>
            ) : (
              invoiceStats.overdueList.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {inv.invoiceNumber}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {inv.customerName} · Due {formatDisplayDate(inv.dueDate, datePref)}
                    </p>
                  </div>
                  <Badge variant="negative" className="tabular-nums shrink-0">
                    {formatCurrency(inv.outstandingMinor, inv.currency)}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming Renewals</CardTitle>
              <CardDescription>Scheduled SaaS & cloud billing</CardDescription>
            </div>
            <Link to="/subscriptions" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              View all →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {upcomingRenewals.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <Repeat className="h-3.5 w-3.5 text-[var(--warning)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {sub.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Next: {formatDisplayDate(sub.nextBillingDate, datePref)}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                  {formatCurrency(sub.amountMinor, sub.currency)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Financial Goal Progress</CardTitle>
              <CardDescription>Strategic studio targets</CardDescription>
            </div>
            <Link to="/goals" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Track →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {db.goals.slice(0, 4).map((g) => {
              const pct = calculatePercent(g.currentAmountMinor, g.targetAmountMinor) ?? 0;
              return (
                <div key={g.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--text-primary)] truncate flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
                      {g.name}
                    </span>
                    <span className="tabular-nums text-[var(--text-secondary)] shrink-0">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                  <ProgressBar
                    percentage={pct}
                    status={pct >= 100 ? 'healthy' : 'accent'}
                    height="sm"
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      <TransactionModal
        open={quickTxType !== null}
        onClose={() => setQuickTxType(null)}
        defaultType={quickTxType ?? 'expense'}
      />
    </motion.div>
  );
};
