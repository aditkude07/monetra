import React, { useMemo, useState } from 'react';
import { Plus, TrendingDown } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TransactionModal } from '@/components/transactions/TransactionModal';
import {
  addMinor,
  calculatePercent,
  formatCurrency,
  formatDisplayDate,
  fromMinorUnits,
  sumMinor,
} from '@/lib/finance/money';
import { convertTransactionMinor } from '@/lib/finance/currency';

export const ExpensesPage: React.FC = () => {
  const { db, dateBounds, periodMetrics, monthlyCashFlow, currentMonthBudgets } = useApp();
  const [modalOpen, setModalOpen] = useState(false);

  const currency = db?.settings.reportingCurrency ?? 'INR';
  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const expenseRecords = useMemo(() => {
    if (!db) return [];
    return db.transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.date >= dateBounds.startDate &&
        t.date <= dateBounds.endDate
    );
  }, [db, dateBounds]);

  const byCategory = useMemo(() => {
    if (!db) return [];
    const map = new Map<string, number>();
    for (const tx of expenseRecords) {
      if (!tx.categoryId) continue;
      const conv = convertTransactionMinor(tx, currency, db.exchangeRates);
      if (!conv.ok) continue;
      map.set(tx.categoryId, addMinor(map.get(tx.categoryId) ?? 0, conv.amountMinor));
    }
    const grand = sumMinor(Array.from(map.values()));
    return Array.from(map.entries())
      .map(([catId, amountMinor]) => {
        const cat = db.categories.find((c) => c.id === catId);
        return {
          name: cat?.name ?? 'Uncategorized',
          amountMinor,
          share: calculatePercent(amountMinor, grand) ?? 0,
        };
      })
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }, [db, expenseRecords, currency]);

  const largestExpenses = useMemo(() => {
    if (!db) return [];
    return expenseRecords
      .map((tx) => {
        const conv = convertTransactionMinor(tx, currency, db.exchangeRates);
        return { tx, convertedMinor: conv.ok ? conv.amountMinor : tx.amountMinor };
      })
      .sort((a, b) => b.convertedMinor - a.convertedMinor)
      .slice(0, 7);
  }, [db, expenseRecords, currency]);

  const trendData = useMemo(
    () =>
      monthlyCashFlow.map((pt) => ({
        month: pt.label,
        Expenses: fromMinorUnits(pt.outflowMinor),
      })),
    [monthlyCashFlow]
  );

  if (!db) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Expenses
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Powered by the same underlying transaction store — no duplicate expense entries ({dateBounds.label}).
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Record Expense
        </Button>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
            <TrendingDown className="h-3.5 w-3.5 text-[var(--negative)]" />
            Total Expenditure ({dateBounds.label})
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(periodMetrics.expensesMinor, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Expense Transactions</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {expenseRecords.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Largest Expense Category</p>
          <p className="mt-2 text-lg font-semibold text-[var(--text-primary)] truncate">
            {byCategory[0]?.name ?? 'N/A'}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Monthly Spending Trend</CardTitle>
              <CardDescription>12-month operating expenditure comparison</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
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
                  formatter={(v: number) => formatCurrency(Math.round(v * 100), currency)}
                />
                <Bar dataKey="Expenses" fill="#F87171" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Expense Categories</CardTitle>
              <CardDescription>Share of total operating spend</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {byCategory.map((item) => (
              <div key={item.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {formatCurrency(item.amountMinor, currency)} ({item.share.toFixed(1)}%)
                  </span>
                </div>
                <ProgressBar percentage={item.share} status="exceeded" height="sm" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Largest Expenses</CardTitle>
              <CardDescription>Highest single disbursements in period</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            {largestExpenses.map(({ tx }) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{tx.description}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {formatDisplayDate(tx.date, datePref)} · {tx.merchant ?? 'Vendor'}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-[var(--negative)] shrink-0">
                  -{formatCurrency(tx.amountMinor, tx.currency)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Dec 2026 Budget Utilization</CardTitle>
              <CardDescription>Current month spending vs allocated budgets</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {currentMonthBudgets.map((b) => (
              <div key={b.budget.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{b.categoryName}</span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {formatCurrency(b.actualMinor, currency, { compact: true })} /{' '}
                    {formatCurrency(b.allocatedMinor, currency, { compact: true })}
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
      </div>

      <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} defaultType="expense" />
    </div>
  );
};
