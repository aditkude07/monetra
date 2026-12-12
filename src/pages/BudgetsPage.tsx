import React, { useMemo, useState } from 'react';
import { Plus, PieChart, AlertTriangle, Trash2, Pencil } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { computeBudgetStatuses } from '@/lib/finance/calculations';
import { formatCurrency, fromMinorUnits, sumMinor } from '@/lib/finance/money';

export const BudgetsPage: React.FC = () => {
  const { db, referenceDate, upsertBudget, deleteBudget } = useApp();
  const [selectedMonth, setSelectedMonth] = useState(referenceDate.slice(0, 7));
  const [modalOpen, setModalOpen] = useState(false);

  const [categoryId, setCategoryId] = useState('cat-exp-cloud');
  const [allocated, setAllocated] = useState('50000');
  const [notes, setNotes] = useState('');

  const currency = db?.settings.reportingCurrency ?? 'INR';

  const statuses = useMemo(() => {
    if (!db) return [];
    return computeBudgetStatuses(
      db.budgets,
      db.transactions,
      db.categories,
      selectedMonth,
      currency,
      db.exchangeRates
    );
  }, [db, selectedMonth, currency]);

  if (!db) return null;

  const expenseCategories = db.categories.filter((c) => c.kind === 'expense');
  const totalAllocated = sumMinor(statuses.map((s) => s.allocatedMinor));
  const totalSpent = sumMinor(statuses.map((s) => s.actualMinor));
  const totalRemaining = totalAllocated - totalSpent;

  const openModal = (prefillCatId?: string, prefillAllocatedMinor?: number) => {
    setCategoryId(prefillCatId ?? expenseCategories[0]?.id ?? '');
    setAllocated(
      prefillAllocatedMinor !== undefined
        ? String(fromMinorUnits(prefillAllocatedMinor))
        : '25000'
    );
    setNotes('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    upsertBudget({
      categoryId,
      month: selectedMonth,
      allocatedMajor: Math.max(0, Number(allocated) || 0),
      currency,
      notes,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Budgets
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Monthly category budgets automatically synchronized with expense transactions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            aria-label="Budget month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-8.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)]"
          />
          <Button size="sm" onClick={() => openModal()}>
            <Plus className="h-3.5 w-3.5" /> Set Budget
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
            <PieChart className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Total Monthly Budget ({selectedMonth})
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(totalAllocated, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Actual Expenditure</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(totalSpent, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Remaining Budget</p>
          <p
            className={`mt-2 text-2xl font-semibold tabular-nums ${
              totalRemaining >= 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
            }`}
          >
            {formatCurrency(totalRemaining, currency, { showSign: true })}
          </p>
        </Card>
      </div>

      {/* Budget Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {statuses.map((item) => (
          <Card key={item.budget.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.categoryColor }}
                />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {item.categoryName}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge
                  variant={
                    item.status === 'exceeded'
                      ? 'negative'
                      : item.status === 'warning'
                      ? 'warning'
                      : item.status === 'unbudgeted'
                      ? 'neutral'
                      : 'positive'
                  }
                >
                  {item.status === 'exceeded'
                    ? 'Exceeded'
                    : item.status === 'warning'
                    ? 'Warning'
                    : item.status === 'unbudgeted'
                    ? 'Zero Budget'
                    : 'On Track'}
                </Badge>
                <button
                  type="button"
                  onClick={() => openModal(item.budget.categoryId, item.budget.allocatedMinor)}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                  aria-label={`Edit ${item.categoryName} budget`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteBudget(item.budget.id)}
                  className="p-1 rounded hover:bg-[var(--negative-soft)] text-[var(--text-secondary)] hover:text-[var(--negative)] cursor-pointer"
                  aria-label={`Delete ${item.categoryName} budget`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between text-xs tabular-nums">
                <span className="text-[var(--text-secondary)]">
                  Spent:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatCurrency(item.actualMinor, currency)}
                  </strong>
                </span>
                <span className="text-[var(--text-muted)]">
                  of {formatCurrency(item.allocatedMinor, currency)}
                </span>
              </div>
              <ProgressBar
                percentage={item.utilizationPercent ?? (item.actualMinor > 0 ? 100 : 0)}
                status={item.status === 'unbudgeted' ? 'info' : item.status}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[var(--border-subtle)] tabular-nums">
              <span className="text-[var(--text-secondary)]">
                {item.utilizationPercent !== null ? `${item.utilizationPercent}% utilized` : 'Zero allocation'}
              </span>
              <span
                className={
                  item.remainingMinor >= 0
                    ? 'text-[var(--positive)] font-medium'
                    : 'text-[var(--negative)] font-semibold flex items-center gap-1'
                }
              >
                {item.remainingMinor < 0 && <AlertTriangle className="h-3 w-3" />}
                {item.remainingMinor >= 0
                  ? `${formatCurrency(item.remainingMinor, currency)} left`
                  : `${formatCurrency(Math.abs(item.remainingMinor), currency)} over`}
              </span>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Set Monthly Budget (${selectedMonth})`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="budget-form">
              Save Budget
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={handleSave} className="space-y-4">
          <Select
            label="Expense Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Input
            label={`Allocated Amount (${currency})`}
            type="number"
            min="0"
            step="1"
            value={allocated}
            onChange={(e) => setAllocated(e.target.value)}
            required
          />
          <Input
            label="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Increased Q4 campaign cap"
          />
        </form>
      </Modal>
    </div>
  );
};
