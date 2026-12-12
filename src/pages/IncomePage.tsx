import React, { useMemo, useState } from 'react';
import { Plus, TrendingUp } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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
import { ProgressBar } from '@/components/ui/ProgressBar';

export const IncomePage: React.FC = () => {
  const { db, dateBounds, periodMetrics, monthlyCashFlow } = useApp();
  const [modalOpen, setModalOpen] = useState(false);

  const currency = db?.settings.reportingCurrency ?? 'INR';
  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const incomeRecords = useMemo(() => {
    if (!db) return [];
    return db.transactions.filter(
      (t) =>
        t.type === 'income' &&
        t.date >= dateBounds.startDate &&
        t.date <= dateBounds.endDate
    );
  }, [db, dateBounds]);

  const byCategory = useMemo(() => {
    if (!db) return [];
    const map = new Map<string, number>();
    for (const tx of incomeRecords) {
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
          name: cat?.name ?? 'Other Income',
          amountMinor,
          share: calculatePercent(amountMinor, grand) ?? 0,
          color: cat?.color ?? '#10B981',
        };
      })
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }, [db, incomeRecords, currency]);

  const bySource = useMemo(() => {
    if (!db) return [];
    const map = new Map<string, number>();
    for (const tx of incomeRecords) {
      const key = tx.merchant || 'Direct Deposit';
      const conv = convertTransactionMinor(tx, currency, db.exchangeRates);
      if (!conv.ok) continue;
      map.set(key, addMinor(map.get(key) ?? 0, conv.amountMinor));
    }
    return Array.from(map.entries())
      .map(([source, amountMinor]) => ({
        source,
        amountMinor,
        amountMajor: fromMinorUnits(amountMinor),
      }))
      .sort((a, b) => b.amountMinor - a.amountMinor)
      .slice(0, 6);
  }, [db, incomeRecords, currency]);

  const trendData = useMemo(
    () =>
      monthlyCashFlow.map((pt) => ({
        month: pt.label,
        Income: fromMinorUnits(pt.inflowMinor),
      })),
    [monthlyCashFlow]
  );

  if (!db) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Income
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Derived directly from cleared & pending income ledger records ({dateBounds.label}).
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Record Income
        </Button>
      </div>

      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--positive)]" />
            Total Income ({dateBounds.label})
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(periodMetrics.revenueMinor, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Income Transactions</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {incomeRecords.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Top Revenue Stream</p>
          <p className="mt-2 text-lg font-semibold text-[var(--text-primary)] truncate">
            {byCategory[0]?.name ?? 'N/A'}
          </p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Monthly Income Trend</CardTitle>
              <CardDescription>12-month cash collections</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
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
                <Area type="monotone" dataKey="Income" stroke="#10B981" fill="#10B981" fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Category Breakdown</CardTitle>
              <CardDescription>Revenue mix by service line</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {byCategory.map((item) => (
              <div key={item.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {formatCurrency(item.amountMinor, currency)} ({item.share.toFixed(1)}%)
                  </span>
                </div>
                <ProgressBar percentage={item.share} status="healthy" height="sm" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Top Sources & Recent Income */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Top Income Sources</CardTitle>
              <CardDescription>Highest contributing clients</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySource} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: 'var(--text-secondary)' }}
                  tickFormatter={(v) => formatCurrency(Math.round(v * 100), currency, { compact: true })}
                />
                <YAxis
                  type="category"
                  dataKey="source"
                  width={120}
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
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
                <Bar dataKey="amountMajor" fill="#10B981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Recent Income Records</CardTitle>
              <CardDescription>Latest receipts in selected period</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            {incomeRecords.slice(0, 8).map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{tx.description}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {formatDisplayDate(tx.date, datePref)} · {tx.merchant ?? 'Client'}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-[var(--positive)] shrink-0">
                  +{formatCurrency(tx.amountMinor, tx.currency)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} defaultType="income" />
    </div>
  );
};
