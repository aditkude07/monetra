import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { Waves, ArrowDownLeft, ArrowUpRight, Info, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import {
  computeCashFlowForecast,
  type ForecastHorizonDays,
  type ForecastScenario,
} from '@/lib/finance/forecasting';
import { formatCurrency, formatDisplayDate, fromMinorUnits, sumMinor } from '@/lib/finance/money';
import type { CurrencyCode } from '@/types/finance';
import { cn } from '@/lib/utils';

export const CashFlowPage: React.FC = () => {
  const {
    db,
    monthlyCashFlow,
    referenceDate,
    addPlannedCashFlowItem,
    deletePlannedCashFlowItem,
  } = useApp();

  const [horizonDays, setHorizonDays] = useState<ForecastHorizonDays>(90);
  const [selectedScenario, setSelectedScenario] = useState<ForecastScenario>('base');
  const [conservativeDelayDays, setConservativeDelayDays] = useState(21);
  const [planModalOpen, setPlanModalOpen] = useState(false);

  const [planType, setPlanType] = useState<'inflow' | 'outflow'>('inflow');
  const [planTitle, setPlanTitle] = useState('');
  const [planAmount, setPlanAmount] = useState('');
  const [planCurrency, setPlanCurrency] = useState<CurrencyCode>('INR');
  const [planDate, setPlanDate] = useState('2027-01-15');
  const [planNotes, setPlanNotes] = useState('');

  const currency = db?.settings.reportingCurrency ?? 'INR';
  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const forecast = useMemo(() => {
    if (!db) return null;
    return computeCashFlowForecast({
      accounts: db.accounts,
      transactions: db.transactions,
      invoices: db.invoices,
      subscriptions: db.subscriptions,
      plannedItems: db.plannedCashFlowItems ?? [],
      reportingCurrency: currency,
      rates: db.exchangeRates,
      horizonDays,
      conservativeDelayDays,
      asOfDate: referenceDate,
    });
  }, [db, currency, horizonDays, conservativeDelayDays, referenceDate]);

  if (!db || !forecast) return null;

  const activeScenarioSummary = forecast.scenarios[selectedScenario];

  const scenarioChartData = forecast.series.map((pt) => ({
    label: pt.label,
    Confirmed: pt.confirmedBalanceMinor !== null ? fromMinorUnits(pt.confirmedBalanceMinor) : null,
    Optimistic: pt.optimisticBalanceMinor !== null ? fromMinorUnits(pt.optimisticBalanceMinor) : null,
    Base: pt.baseBalanceMinor !== null ? fromMinorUnits(pt.baseBalanceMinor) : null,
    Conservative: pt.conservativeBalanceMinor !== null ? fromMinorUnits(pt.conservativeBalanceMinor) : null,
  }));

  const historicalMonthlyChart = monthlyCashFlow.map((pt) => ({
    month: pt.label,
    Inflow: fromMinorUnits(pt.inflowMinor),
    Outflow: fromMinorUnits(pt.outflowMinor),
    Balance: fromMinorUnits(pt.endingBalanceMinor),
  }));

  const totalConfirmedInflow = sumMinor(monthlyCashFlow.map((m) => m.inflowMinor));
  const totalConfirmedOutflow = sumMinor(monthlyCashFlow.map((m) => m.outflowMinor));

  const handleAddPlanned = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTitle.trim() || Number(planAmount) <= 0) return;
    addPlannedCashFlowItem({
      type: planType,
      title: planTitle,
      amountMajor: Number(planAmount),
      currency: planCurrency,
      expectedDate: planDate,
      notes: planNotes,
    });
    setPlanModalOpen(false);
    setPlanTitle('');
    setPlanAmount('');
    setPlanNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Cash Flow & Scenario Forecasting
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Starts from verified as-of-date cash ({formatCurrency(forecast.startingCashMinor, currency)} on {formatDisplayDate(forecast.asOfDate, datePref)}). Forecasts are estimates, not guaranteed outcomes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs">
            {([30, 60, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setHorizonDays(days)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors',
                  horizonDays === days
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {days}D
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => setPlanModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Planned Item
          </Button>
        </div>
      </div>

      {/* Scenario Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['optimistic', 'base', 'conservative'] as const).map((key) => {
          const sc = forecast.scenarios[key];
          const isSelected = selectedScenario === key;
          return (
            <Card
              key={key}
              hoverable
              onClick={() => setSelectedScenario(key)}
              className={cn(
                'p-4 cursor-pointer transition-all space-y-2',
                isSelected && 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">{sc.label}</span>
                <Badge
                  variant={
                    sc.shortfallDate
                      ? 'negative'
                      : key === 'optimistic'
                      ? 'positive'
                      : key === 'base'
                      ? 'info'
                      : 'warning'
                  }
                >
                  {sc.shortfallDate ? `Shortfall ${sc.shortfallDate}` : `${horizonDays}D Estimate`}
                </Badge>
              </div>
              <p className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(sc.endingBalanceMinor, currency)}
              </p>
              <div className="flex items-center justify-between text-[11px] tabular-nums text-[var(--text-secondary)]">
                <span className="text-[var(--positive)]">
                  +{formatCurrency(sc.totalInflowMinor, currency, { compact: true })} in
                </span>
                <span className="text-[var(--negative)]">
                  -{formatCurrency(sc.totalOutflowMinor, currency, { compact: true })} out
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Scenario Balance Chart (Solid Historical + Dashed Forecast) */}
      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center">
          <div>
            <CardTitle>{horizonDays}-Day Multi-Scenario Cash Balance Forecast</CardTitle>
            <CardDescription>
              Solid cyan line = confirmed historical cash · Dashed lines = projected scenario trajectories
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="delay-days" className="text-[var(--text-secondary)]">
              Conservative invoice delay (days):
            </label>
            <input
              id="delay-days"
              type="number"
              min="0"
              max="60"
              value={conservativeDelayDays}
              onChange={(e) => setConservativeDelayDays(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
              className="h-8 w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2 text-xs tabular-nums text-[var(--text-primary)]"
            />
          </div>
        </CardHeader>
        <CardContent className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={scenarioChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                axisLine={false}
                tickLine={false}
                width={72}
                tickFormatter={(v) => formatCurrency(Math.round(v * 100), currency, { compact: true })}
              />
              <ReferenceLine x="Today" stroke="var(--border-strong)" strokeDasharray="3 3" />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
                formatter={(v: number) => formatCurrency(Math.round(v * 100), currency)}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="Confirmed"
                stroke="#38BDF8"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="Optimistic"
                stroke="#10B981"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="Base"
                stroke="#A78BFA"
                strokeWidth={2.25}
                strokeDasharray="6 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="Conservative"
                stroke="#F59E0B"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Scenario Assumptions & Planned Inflows/Outflows */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>{activeScenarioSummary.label} — Assumptions & Metrics</CardTitle>
              <CardDescription>Transparent deterministic modeling inputs</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
                <p className="text-[var(--text-muted)]">Expected Inflows ({horizonDays}D)</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--positive)]">
                  {formatCurrency(activeScenarioSummary.totalInflowMinor, currency)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3">
                <p className="text-[var(--text-muted)]">Expected Outflows ({horizonDays}D)</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--negative)]">
                  {formatCurrency(activeScenarioSummary.totalOutflowMinor, currency)}
                </p>
              </div>
            </div>

            {activeScenarioSummary.shortfallDate && (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--negative)]/40 bg-[var(--negative-soft)] p-3 text-[var(--negative)]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Potential cash shortfall projected on <strong>{activeScenarioSummary.shortfallDate}</strong> under {activeScenarioSummary.label} assumptions.
                </span>
              </div>
            )}

            <ul className="space-y-1.5 text-[var(--text-secondary)] list-disc pl-4">
              {activeScenarioSummary.assumptions.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
            <p className="text-[11px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-2.5 flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              Calendar year (Jan–Dec 2026) reporting shown below; Indian Financial Year (Apr–Mar) can be filtered via custom dates in Reports.
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>User-Defined Planned Inflows & Outflows</CardTitle>
              <CardDescription>Custom expected events included in scenario forecasts without modifying confirmed ledger history</CardDescription>
            </div>
            <Button variant="outline" size="xs" onClick={() => setPlanModalOpen(true)}>
              <Plus className="h-3 w-3" /> Add Item
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(db.plannedCashFlowItems ?? []).length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                No planned inflows or outflows added yet.
              </p>
            ) : (
              (db.plannedCashFlowItems ?? []).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.type === 'inflow' ? (
                      <ArrowDownLeft className="h-4 w-4 text-[var(--positive)] shrink-0" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4 text-[var(--negative)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)] truncate">{item.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Expected {formatDisplayDate(item.expectedDate, datePref)}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        item.type === 'inflow' ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
                      )}
                    >
                      {item.type === 'inflow' ? '+' : '-'}
                      {formatCurrency(item.amountMinor, item.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deletePlannedCashFlowItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="p-1 rounded hover:bg-[var(--negative-soft)] text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmed 12-Month Historical Cash Flow Chart */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-[var(--accent-primary)]" />
              Confirmed 12-Month Historical Cash Movement
            </CardTitle>
            <CardDescription>
              Confirmed Inflows: {formatCurrency(totalConfirmedInflow, currency)} · Confirmed Outflows: {formatCurrency(totalConfirmedOutflow, currency)}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={historicalMonthlyChart}>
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
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="Inflow" fill="#10B981" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Outflow" fill="#F87171" radius={[3, 3, 0, 0]} />
              <Line type="monotone" dataKey="Balance" stroke="#38BDF8" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Add Planned Item Modal */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title="Add Planned Cash Flow Item"
        description="Included in scenario projections only; does not alter confirmed ledger transactions."
        footer={
          <>
            <Button variant="outline" onClick={() => setPlanModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="planned-cf-form">
              Add Planned Item
            </Button>
          </>
        }
      >
        <form id="planned-cf-form" onSubmit={handleAddPlanned} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Type"
              value={planType}
              onChange={(e) => setPlanType(e.target.value as 'inflow' | 'outflow')}
              options={[
                { value: 'inflow', label: 'Planned Inflow' },
                { value: 'outflow', label: 'Planned Outflow' },
              ]}
            />
            <Input
              label="Expected Date"
              type="date"
              value={planDate}
              onChange={(e) => setPlanDate(e.target.value)}
              required
            />
          </div>
          <Input
            label="Description"
            placeholder="e.g., Q1 Hardware Upgrade or Retainer Deposit"
            value={planTitle}
            onChange={(e) => setPlanTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Amount"
              type="number"
              min="1"
              step="0.01"
              value={planAmount}
              onChange={(e) => setPlanAmount(e.target.value)}
              required
            />
            <Select
              label="Currency"
              value={planCurrency}
              onChange={(e) => setPlanCurrency(e.target.value as CurrencyCode)}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'USD', label: 'USD ($)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
              ]}
            />
          </div>
          <Input
            label="Notes (optional)"
            value={planNotes}
            onChange={(e) => setPlanNotes(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
};
