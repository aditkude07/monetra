import React, { useMemo, useState } from 'react';
import { Download, Printer, BarChart3 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { MonetraLogo } from '@/components/brand/MonetraLogo';
import {
  computeBudgetStatuses,
  computeInvoiceSummary,
  computePeriodMetrics,
  downloadCsvFile,
  normalizeSubscriptionCost,
  resolveDateBounds,
} from '@/lib/finance/calculations';
import { convertAmountMinor, convertTransactionMinor } from '@/lib/finance/currency';
import {
  addMinor,
  calculatePercent,
  formatCurrency,
  formatDisplayDate,
  fromMinorUnits,
  sumMinor,
} from '@/lib/finance/money';
import type { DateRangePreset } from '@/types/finance';

type ReportTab =
  | 'income_expense'
  | 'monthly_perf'
  | 'expense_categories'
  | 'cash_flow'
  | 'budget_vs_actual'
  | 'outstanding_invoices'
  | 'subscriptions'
  | 'customer_payments';

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: 'income_expense', label: 'Income & Expense' },
  { id: 'monthly_perf', label: 'Monthly Performance' },
  { id: 'expense_categories', label: 'Expense Categories' },
  { id: 'cash_flow', label: 'Cash Flow Statement' },
  { id: 'budget_vs_actual', label: 'Budget vs Actual' },
  { id: 'outstanding_invoices', label: 'Outstanding Invoices' },
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'customer_payments', label: 'Customer Payments' },
];

export const ReportsPage: React.FC = () => {
  const { db, monthlyCashFlow, referenceDate } = useApp();
  const [activeTab, setActiveTab] = useState<ReportTab>('income_expense');
  const [preset, setPreset] = useState<DateRangePreset>('this_year');
  const [customStart, setCustomStart] = useState('2026-01-01');
  const [customEnd, setCustomEnd] = useState(referenceDate);

  const bounds = useMemo(
    () => resolveDateBounds(preset, referenceDate, customStart, customEnd),
    [preset, referenceDate, customStart, customEnd]
  );

  const currency = db?.settings.reportingCurrency ?? 'INR';
  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const metrics = useMemo(() => {
    if (!db) return null;
    return computePeriodMetrics(db.transactions, currency, db.exchangeRates, bounds);
  }, [db, currency, bounds]);

  const expenseCategories = useMemo(() => {
    if (!db) return [];
    const map = new Map<string, number>();
    for (const tx of db.transactions) {
      if (tx.type !== 'expense' || !tx.categoryId) continue;
      if (tx.date < bounds.startDate || tx.date > bounds.endDate) continue;
      const conv = convertTransactionMinor(tx, currency, db.exchangeRates);
      if (!conv.ok) continue;
      map.set(tx.categoryId, addMinor(map.get(tx.categoryId) ?? 0, conv.amountMinor));
    }
    const total = sumMinor(Array.from(map.values()));
    return Array.from(map.entries())
      .map(([id, minor]) => ({
        name: db.categories.find((c) => c.id === id)?.name ?? 'Uncategorized',
        minor,
        share: calculatePercent(minor, total) ?? 0,
      }))
      .sort((a, b) => b.minor - a.minor);
  }, [db, bounds, currency]);

  const budgetRows = useMemo(() => {
    if (!db) return [];
    return computeBudgetStatuses(
      db.budgets,
      db.transactions,
      db.categories,
      referenceDate.slice(0, 7),
      currency,
      db.exchangeRates
    );
  }, [db, referenceDate, currency]);

  const outstandingInvoices = useMemo(() => {
    if (!db) return [];
    return db.invoices
      .map((inv) => ({
        invoice: inv,
        summary: computeInvoiceSummary(inv, referenceDate),
        customer: db.customers.find((c) => c.id === inv.customerId),
      }))
      .filter(
        (r) =>
          r.summary.status !== 'draft' &&
          r.summary.status !== 'cancelled' &&
          r.summary.outstandingMinor > 0
      );
  }, [db, referenceDate]);

  const customerPaymentHistory = useMemo(() => {
    if (!db) return [];
    const rows: {
      paymentId: string;
      date: string;
      invoiceNumber: string;
      customerCompany: string;
      reference: string;
      amountMinor: number;
      currency: typeof currency;
    }[] = [];

    for (const inv of db.invoices) {
      const customer = db.customers.find((c) => c.id === inv.customerId);
      for (const p of inv.payments) {
        if (p.date < bounds.startDate || p.date > bounds.endDate) continue;
        rows.push({
          paymentId: p.id,
          date: p.date,
          invoiceNumber: inv.invoiceNumber,
          customerCompany: customer?.company ?? 'Client',
          reference: p.reference,
          amountMinor: p.amountMinor,
          currency: inv.currency,
        });
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [db, bounds]);

  if (!db || !metrics) return null;

  const handleExportCsv = () => {
    if (activeTab === 'income_expense') {
      downloadCsvFile(
        `monetra-income-expense-${bounds.startDate}.csv`,
        ['Metric', 'Amount', 'Currency', 'Period'],
        [
          ['Total Revenue (Cash-Basis)', fromMinorUnits(metrics.revenueMinor).toFixed(2), currency, bounds.label],
          ['Total Expenses (Cash-Basis)', fromMinorUnits(metrics.expensesMinor).toFixed(2), currency, bounds.label],
          ['Net Income', fromMinorUnits(metrics.netIncomeMinor).toFixed(2), currency, bounds.label],
          ['Profit Margin (%)', metrics.profitMarginPercent !== null ? String(metrics.profitMarginPercent) : 'N/A', '%', bounds.label],
        ]
      );
    } else if (activeTab === 'monthly_perf' || activeTab === 'cash_flow') {
      downloadCsvFile(
        `monetra-monthly-performance.csv`,
        ['Month', 'Inflows', 'Outflows', 'Net Income', 'Ending Balance', 'Currency'],
        monthlyCashFlow.map((m) => [
          m.month,
          fromMinorUnits(m.inflowMinor).toFixed(2),
          fromMinorUnits(m.outflowMinor).toFixed(2),
          fromMinorUnits(m.netMinor).toFixed(2),
          fromMinorUnits(m.endingBalanceMinor).toFixed(2),
          currency,
        ])
      );
    } else if (activeTab === 'expense_categories') {
      downloadCsvFile(
        `monetra-expense-categories.csv`,
        ['Category', 'Amount', 'Currency', 'Share (%)'],
        expenseCategories.map((c) => [c.name, fromMinorUnits(c.minor).toFixed(2), currency, c.share.toFixed(1)])
      );
    } else if (activeTab === 'budget_vs_actual') {
      downloadCsvFile(
        `monetra-budget-vs-actual.csv`,
        ['Category', 'Allocated', 'Actual', 'Remaining', 'Utilization (%)', 'Status'],
        budgetRows.map((b) => [
          b.categoryName,
          fromMinorUnits(b.allocatedMinor).toFixed(2),
          fromMinorUnits(b.actualMinor).toFixed(2),
          fromMinorUnits(b.remainingMinor).toFixed(2),
          b.utilizationPercent !== null ? String(b.utilizationPercent) : 'N/A',
          b.status,
        ])
      );
    } else if (activeTab === 'outstanding_invoices') {
      downloadCsvFile(
        `monetra-outstanding-invoices.csv`,
        ['Invoice #', 'Customer', 'Due Date', 'Status', 'Total', 'Outstanding', 'Currency'],
        outstandingInvoices.map((r) => [
          r.invoice.invoiceNumber,
          r.customer?.company ?? '',
          r.invoice.dueDate,
          r.summary.status,
          fromMinorUnits(r.summary.totalMinor).toFixed(2),
          fromMinorUnits(r.summary.outstandingMinor).toFixed(2),
          r.invoice.currency,
        ])
      );
    } else if (activeTab === 'customer_payments') {
      downloadCsvFile(
        `monetra-customer-payments.csv`,
        ['Date', 'Customer', 'Invoice #', 'Reference', 'Amount', 'Currency'],
        customerPaymentHistory.map((p) => [
          p.date,
          p.customerCompany,
          p.invoiceNumber,
          p.reference,
          fromMinorUnits(p.amountMinor).toFixed(2),
          p.currency,
        ])
      );
    } else {
      downloadCsvFile(
        `monetra-subscriptions-report.csv`,
        ['Name', 'Provider', 'Frequency', 'Amount', 'Currency', 'Monthly Est', 'Annual Est', 'Status'],
        db.subscriptions.map((s) => {
          const norm = normalizeSubscriptionCost(s.amountMinor, s.frequency);
          return [
            s.name,
            s.provider,
            s.frequency,
            fromMinorUnits(s.amountMinor).toFixed(2),
            s.currency,
            fromMinorUnits(norm.monthlyMinor).toFixed(2),
            fromMinorUnits(norm.annualMinor).toFixed(2),
            s.status,
          ];
        })
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Financial Reports
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Audit-ready business statements matching dashboard totals for equivalent filters ({currency}, cash-basis).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print / Save PDF
          </Button>
        </div>
      </div>

      {/* Report Selector & Date Filter */}
      <Card className="p-3.5 space-y-3 no-print">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            aria-label="Report period"
            value={preset}
            onChange={(e) => setPreset(e.target.value as DateRangePreset)}
            className="h-8.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="this_month">This Month</option>
            <option value="last_3_months">Last 3 Months</option>
            <option value="last_6_months">Last 6 Months</option>
            <option value="this_year">Calendar Year 2026</option>
            <option value="all_time">All Time</option>
            <option value="custom">Custom Range</option>
          </select>
          {preset === 'custom' && (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs"
              />
              <span className="text-[var(--text-muted)]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs"
              />
            </>
          )}
        </div>
      </Card>

      {/* Report Content Surface */}
      <Card className="print-surface overflow-hidden">
        <CardHeader className="border-b border-[var(--border-subtle)] flex-col sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="hidden print:block pb-2">
              <MonetraLogo size="sm" showTagline />
            </div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[var(--accent-primary)] no-print" />
              {REPORT_TABS.find((t) => t.id === activeTab)?.label} Statement
            </CardTitle>
            <CardDescription>
              {db.settings.businessName} · Period: {bounds.label} ({bounds.startDate} to {bounds.endDate}) · Currency: {currency} · Generated {formatDisplayDate(referenceDate, datePref)}
            </CardDescription>
          </div>
          <Badge variant="neutral">Cash-Basis Statement</Badge>
        </CardHeader>

        <CardContent className="pt-5">
          {activeTab === 'income_expense' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="rounded-lg border border-[var(--border-subtle)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Total Revenue</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--positive)]">
                    {formatCurrency(metrics.revenueMinor, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Total Expenses</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--negative)]">
                    {formatCurrency(metrics.expensesMinor, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Net Income</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(metrics.netIncomeMinor, currency, { showSign: true })}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Profit Margin</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {metrics.profitMarginPercent !== null ? `${metrics.profitMarginPercent}%` : 'N/A'}
                  </p>
                </div>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Internal transfers are excluded from both Revenue and Expenses. Unpaid invoices remain outside cash-basis Revenue until payment is recorded.
              </p>
            </div>
          )}

          {(activeTab === 'monthly_perf' || activeTab === 'cash_flow') && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">Month</th>
                    <th className="py-2.5 px-3 text-right">Revenue / Inflows</th>
                    <th className="py-2.5 px-3 text-right">Expenses / Outflows</th>
                    <th className="py-2.5 px-3 text-right">Net Income</th>
                    <th className="py-2.5 px-3 text-right">Ending Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {monthlyCashFlow.map((pt) => (
                    <tr key={pt.month}>
                      <td className="py-2.5 px-3 font-medium">{pt.label}</td>
                      <td className="py-2.5 px-3 text-right text-[var(--positive)]">
                        {formatCurrency(pt.inflowMinor, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--negative)]">
                        {formatCurrency(pt.outflowMinor, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {formatCurrency(pt.netMinor, currency, { showSign: true })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {formatCurrency(pt.endingBalanceMinor, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'expense_categories' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">Expense Category</th>
                    <th className="py-2.5 px-3 text-right">Amount ({currency})</th>
                    <th className="py-2.5 px-3 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {expenseCategories.map((c) => (
                    <tr key={c.name}>
                      <td className="py-2.5 px-3 font-medium">{c.name}</td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(c.minor, currency)}</td>
                      <td className="py-2.5 px-3 text-right">{c.share.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'budget_vs_actual' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">Category (Dec 2026)</th>
                    <th className="py-2.5 px-3 text-right">Allocated</th>
                    <th className="py-2.5 px-3 text-right">Actual</th>
                    <th className="py-2.5 px-3 text-right">Variance</th>
                    <th className="py-2.5 px-3 text-right">Utilization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {budgetRows.map((b) => (
                    <tr key={b.budget.id}>
                      <td className="py-2.5 px-3 font-medium">{b.categoryName}</td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(b.allocatedMinor, currency)}</td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(b.actualMinor, currency)}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold ${
                          b.remainingMinor >= 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
                        }`}
                      >
                        {formatCurrency(b.remainingMinor, currency, { showSign: true })}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {b.utilizationPercent !== null ? `${b.utilizationPercent}%` : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'outstanding_invoices' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {outstandingInvoices.map(({ invoice, summary, customer }) => (
                    <tr key={invoice.id}>
                      <td className="py-2.5 px-3 font-medium">{invoice.invoiceNumber}</td>
                      <td className="py-2.5 px-3">{customer?.company ?? ''}</td>
                      <td className="py-2.5 px-3">{formatDisplayDate(invoice.dueDate, datePref)}</td>
                      <td className="py-2.5 px-3 uppercase">{summary.status.replace('_', ' ')}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[var(--warning)]">
                        {formatCurrency(summary.outstandingMinor, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'customer_payments' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">Payment Date</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Reference</th>
                    <th className="py-2.5 px-3 text-right">Amount Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {customerPaymentHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                        No customer invoice payments in the selected date range.
                      </td>
                    </tr>
                  ) : (
                    customerPaymentHistory.map((p) => (
                      <tr key={p.paymentId}>
                        <td className="py-2.5 px-3">{formatDisplayDate(p.date, datePref)}</td>
                        <td className="py-2.5 px-3 font-medium">{p.customerCompany}</td>
                        <td className="py-2.5 px-3">{p.invoiceNumber}</td>
                        <td className="py-2.5 px-3 text-[var(--text-secondary)]">{p.reference}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--positive)]">
                          {formatCurrency(p.amountMinor, p.currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'subscriptions' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">Subscription</th>
                    <th className="py-2.5 px-3">Frequency</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Native Cost</th>
                    <th className="py-2.5 px-3 text-right">Annual Est ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {db.subscriptions.map((s) => {
                    const norm = normalizeSubscriptionCost(s.amountMinor, s.frequency);
                    const conv = convertAmountMinor(norm.annualMinor, s.currency, currency, db.exchangeRates);
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3 font-medium">{s.name}</td>
                        <td className="py-2.5 px-3 capitalize">{s.frequency}</td>
                        <td className="py-2.5 px-3 capitalize">{s.status}</td>
                        <td className="py-2.5 px-3 text-right">
                          {formatCurrency(s.amountMinor, s.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {conv.ok ? formatCurrency(conv.amountMinor, currency) : 'Missing FX Rate'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
