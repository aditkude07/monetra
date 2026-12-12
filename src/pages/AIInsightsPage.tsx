import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Send,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  X,
  Lock,
  Bot,
  User,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  askFinancialAssistant,
  SUGGESTED_AI_QUESTIONS,
  type AIValidatedResponse,
  type SanitizedFinancialContext,
} from '@/lib/ai/geminiClient';
import { computeInvoiceSummary, normalizeSubscriptionCost } from '@/lib/finance/calculations';
import { convertAmountMinor, convertTransactionMinor } from '@/lib/finance/currency';
import { addMinor, calculatePercent, formatCurrency, sumMinor } from '@/lib/finance/money';
import { isSupabaseConfigured } from '@/lib/supabase';
import { cn } from '@/lib/utils';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: AIValidatedResponse;
  error?: string;
}

export const AIInsightsPage: React.FC = () => {
  const {
    db,
    dateBounds,
    periodMetrics,
    accountBalances,
    monthlyCashFlow,
    currentMonthBudgets,
    anomalies,
    baseForecast90d,
    referenceDate,
    dismissAnomaly,
    restoreDismissedAnomalies,
  } = useApp();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDismissed, setShowDismissed] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const currency = db?.settings.reportingCurrency ?? 'INR';

  const sanitizedContext = useMemo<SanitizedFinancialContext | null>(() => {
    if (!db) return null;

    const catTotals = new Map<string, number>();
    for (const tx of db.transactions) {
      if (tx.type !== 'expense' || !tx.categoryId) continue;
      if (tx.date < dateBounds.startDate || tx.date > dateBounds.endDate) continue;
      const conv = convertTransactionMinor(tx, currency, db.exchangeRates);
      if (!conv.ok) continue;
      catTotals.set(tx.categoryId, addMinor(catTotals.get(tx.categoryId) ?? 0, conv.amountMinor));
    }
    const totalExp = sumMinor(Array.from(catTotals.values()));
    const topExpenseCategories = Array.from(catTotals.entries())
      .map(([id, minor]) => ({
        name: db.categories.find((c) => c.id === id)?.name ?? 'Other',
        amountMinor: minor,
        formatted: formatCurrency(minor, currency),
        sharePercent: calculatePercent(minor, totalExp) ?? 0,
      }))
      .sort((a, b) => b.amountMinor - a.amountMinor)
      .slice(0, 5);

    const overdueInvoices = db.invoices
      .map((inv) => ({
        inv,
        s: computeInvoiceSummary(inv, referenceDate),
        cust: db.customers.find((c) => c.id === inv.customerId),
      }))
      .filter((r) => r.s.status === 'overdue')
      .map((r) => ({
        invoiceNumber: r.inv.invoiceNumber,
        customerCompany: r.cust?.company ?? 'Client',
        dueDate: r.inv.dueDate,
        outstandingFormatted: formatCurrency(r.s.outstandingMinor, r.inv.currency),
      }));

    const exceededBudgets = currentMonthBudgets
      .filter((b) => b.status === 'exceeded')
      .map((b) => ({
        categoryName: b.categoryName,
        allocatedFormatted: formatCurrency(b.allocatedMinor, currency),
        actualFormatted: formatCurrency(b.actualMinor, currency),
        utilizationPercent: b.utilizationPercent,
      }));

    const topSubscriptions = db.subscriptions
      .filter((s) => s.status === 'active')
      .map((s) => {
        const norm = normalizeSubscriptionCost(s.amountMinor, s.frequency);
        const conv = convertAmountMinor(norm.annualMinor, s.currency, currency, db.exchangeRates);
        const annualMinor = conv.ok ? conv.amountMinor : norm.annualMinor;
        return {
          name: s.name,
          annualMinor,
          annualFormatted: formatCurrency(annualMinor, currency),
          frequency: s.frequency,
        };
      })
      .sort((a, b) => b.annualMinor - a.annualMinor)
      .slice(0, 5);

    return {
      businessName: db.settings.businessName,
      reportingCurrency: currency,
      periodLabel: dateBounds.label,
      startDate: dateBounds.startDate,
      endDate: dateBounds.endDate,
      revenueMinor: periodMetrics.revenueMinor,
      expensesMinor: periodMetrics.expensesMinor,
      netIncomeMinor: periodMetrics.netIncomeMinor,
      profitMarginPercent: periodMetrics.profitMarginPercent,
      revenueChangePercent: periodMetrics.revenueChangePercent,
      expensesChangePercent: periodMetrics.expensesChangePercent,
      totalCashMinor: accountBalances.totalReportingBalanceMinor,
      overdueInvoices,
      exceededBudgets,
      topExpenseCategories,
      topSubscriptions,
      recentMonths: monthlyCashFlow.slice(-6).map((m) => ({
        label: m.label,
        inflowMinor: m.inflowMinor,
        outflowMinor: m.outflowMinor,
        netMinor: m.netMinor,
      })),
      projected90dBaseEndingMinor: baseForecast90d?.scenarios.base.endingBalanceMinor ?? 0,
      projected90dShortfallDate: baseForecast90d?.scenarios.base.shortfallDate ?? null,
      anomalyTitles: anomalies.filter((a) => !a.dismissed).map((a) => a.title),
    };
  }, [
    db,
    currency,
    dateBounds,
    periodMetrics,
    accountBalances.totalReportingBalanceMinor,
    monthlyCashFlow,
    currentMonthBudgets,
    anomalies,
    baseForecast90d,
    referenceDate,
  ]);

  if (!db || !sanitizedContext) return null;

  const activeAnomalies = anomalies.filter((a) => !a.dismissed);
  const dismissedCount = anomalies.length - activeAnomalies.length;
  const displayedAnomalies = showDismissed ? anomalies : activeAnomalies;

  const handleAsk = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await askFinancialAssistant(trimmed, sanitizedContext);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: response.answer,
          meta: response,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Unable to reach Gemini API Edge Function. Verify Supabase configuration or check Edge Function logs.',
          error: err instanceof Error ? err.message : 'Request failed',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              AI Insights & Anomaly Intelligence
            </h1>
            <Badge variant={isSupabaseConfigured ? 'positive' : 'info'}>
              {isSupabaseConfigured
                ? 'Gemini Edge Function Ready'
                : 'Deterministic Local Mode (Gemini Key Not Connected)'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Read-only financial Q&A powered by verified ledger calculations, paired with statistical anomaly detection.
          </p>
        </div>
      </div>

      {/* Top Financial Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Active Cash Reserve</p>
          <p className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(accountBalances.totalReportingBalanceMinor, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Net Income ({dateBounds.label})</p>
          <p className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--positive)]">
            {formatCurrency(periodMetrics.netIncomeMinor, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">90D Base Forecast</p>
          <p className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--info)]">
            {formatCurrency(baseForecast90d?.scenarios.base.endingBalanceMinor ?? 0, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Active Anomaly Alerts</p>
          <p className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--warning)]">
            {activeAnomalies.length} requiring review
          </p>
        </Card>
      </div>

      {/* Main Split Workspace: Chat Assistant (7 cols) + Anomaly Detection Feed (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* AI Chat Workspace */}
        <Card className="xl:col-span-7 flex flex-col min-h-[540px]">
          <CardHeader className="border-b border-[var(--border-subtle)] pb-3.5">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
                Financial Assistant (Read-Only)
              </CardTitle>
              <CardDescription>
                {isSupabaseConfigured
                  ? 'Routes questions via Supabase Edge Function to Gemini without exposing API keys.'
                  : 'Answers deterministically from your verified ledger until Gemini API credentials are configured on Supabase Edge Functions.'}
              </CardDescription>
            </div>
            <Badge variant="neutral" className="shrink-0">
              <Lock className="h-3 w-3" /> Read-Only
            </Badge>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col justify-between gap-4 pt-4">
            {/* Suggested Questions */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Suggested Financial Questions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_AI_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => void handleAsk(q)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation History */}
            <div className="flex-1 overflow-y-auto space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4 max-h-[340px]">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-10 text-center space-y-2">
                  <Bot className="h-7 w-7 text-[var(--accent-primary)]" />
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Ask a question about {db.settings.businessName}
                  </p>
                  <p className="text-xs max-w-md text-[var(--text-secondary)]">
                    Select any prompt above or enter your own question. All numeric calculations are performed deterministically before interpretation.
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex gap-2.5 text-xs',
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    )}
                  >
                    {msg.role === 'assistant' && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                        <Bot className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <div
                      className={cn(
                        'rounded-xl px-3.5 py-2.5 max-w-[85%] space-y-2',
                        msg.role === 'user'
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                      )}
                    >
                      {msg.meta && (
                        <div className="flex items-center gap-1.5">
                          <Badge variant={msg.meta.source === 'gemini-api' ? 'positive' : 'info'}>
                            {msg.meta.source === 'gemini-api'
                              ? `Gemini (${msg.meta.model ?? '2.5-flash'})`
                              : 'Deterministic Ledger Analysis'}
                          </Badge>
                        </div>
                      )}
                      <p className="leading-relaxed">{msg.text}</p>
                      {msg.error && (
                        <p className="text-[11px] text-[var(--negative)]">{msg.error}</p>
                      )}
                      {msg.meta && msg.meta.supportingMetrics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.meta.supportingMetrics.map((m, i) => (
                            <span
                              key={i}
                              className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--text-secondary)]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                      {msg.meta && msg.meta.referencedSections.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {msg.meta.referencedSections.map((sec) => (
                            <Link
                              key={sec.route + sec.label}
                              to={sec.route}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                            >
                              {sec.label} <ArrowRight className="h-3 w-3" />
                            </Link>
                          ))}
                        </div>
                      )}
                      {msg.meta?.limitations && (
                        <p className="text-[11px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-1.5">
                          Note: {msg.meta.limitations}
                        </p>
                      )}
                    </div>
                    {msg.role === 'user' && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                        <User className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                ))
              )}
              {loading && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
                  Analyzing financial summary...
                </div>
              )}
            </div>

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAsk(input);
              }}
              className="flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about revenue, expenses, overdue invoices, or cash outlook..."
                className="h-10 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <Button type="submit" disabled={loading || !input.trim()}>
                <Send className="h-4 w-4" />
                Ask
              </Button>
            </form>

            {/* Transparent Security & Setup Note */}
            <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--positive)] shrink-0 mt-0.5" />
              <span>
                <strong>Privacy & Key Security:</strong> Gemini calls run only through the server-side Supabase Edge Function (`supabase/functions/ai-insights`), never from browser JavaScript. Only sanitized numeric summaries are shared.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Intelligent Anomaly Detection Panel */}
        <Card className="xl:col-span-5 flex flex-col">
          <CardHeader className="border-b border-[var(--border-subtle)] pb-3.5">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
                Anomaly Detection Alerts
              </CardTitle>
              <CardDescription>
                Statistical (IQR, 3M moving avg) & rule-based items flagged for review
              </CardDescription>
            </div>
            {dismissedCount > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowDismissed((s) => !s)}
                  className="text-[11px] text-[var(--text-secondary)] hover:underline cursor-pointer"
                >
                  {showDismissed ? 'Hide dismissed' : `Show dismissed (${dismissedCount})`}
                </button>
                <button
                  type="button"
                  onClick={restoreDismissedAnomalies}
                  title="Restore dismissed alerts"
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-4 space-y-3 max-h-[540px] overflow-y-auto">
            {displayedAnomalies.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <CheckCircle2 className="h-7 w-7 mx-auto text-[var(--positive)]" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No active anomalies require review
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  All statistical expense checks, budgets, and receivables look healthy.
                </p>
              </div>
            ) : (
              displayedAnomalies.map((alert) => (
                <div
                  key={alert.id}
                  className={cn(
                    'rounded-xl border p-3.5 space-y-2 transition-colors',
                    alert.dismissed
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-main)] opacity-60'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-main)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle
                        className={cn(
                          'h-4 w-4 mt-0.5 shrink-0',
                          alert.severity === 'critical'
                            ? 'text-[var(--negative)]'
                            : alert.severity === 'warning'
                            ? 'text-[var(--warning)]'
                            : 'text-[var(--info)]'
                        )}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {alert.title}
                          </p>
                          <Badge
                            variant={
                              alert.severity === 'critical'
                                ? 'negative'
                                : alert.severity === 'warning'
                                ? 'warning'
                                : 'info'
                            }
                          >
                            {alert.severity}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {alert.explanation}
                        </p>
                      </div>
                    </div>

                    {!alert.dismissed && (
                      <button
                        type="button"
                        onClick={() => dismissAnomaly(alert.id)}
                        title="Dismiss alert"
                        aria-label={`Dismiss ${alert.title}`}
                        className="p-1 rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="rounded-lg bg-[var(--bg-card)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] space-y-0.5">
                    <p>
                      <span className="text-[var(--text-muted)]">Data:</span> {alert.supportingData}
                    </p>
                    <p>
                      <span className="text-[var(--text-muted)]">Method:</span> {alert.detectionMethod}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-0.5 text-[11px]">
                    <span className="text-[var(--text-muted)]">{alert.suggestedAction}</span>
                    <Link
                      to={alert.route}
                      className="font-medium text-[var(--accent-primary)] hover:underline shrink-0 ml-2"
                    >
                      Inspect →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
