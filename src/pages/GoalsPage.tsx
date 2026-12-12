import React, { useState } from 'react';
import { Plus, Target, Trash2, Info } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { calculatePercent, formatCurrency, formatDisplayDate } from '@/lib/finance/money';
import type { CurrencyCode, FinancialGoal, GoalCategory } from '@/types/finance';

export const GoalsPage: React.FC = () => {
  const { db, referenceDate, addGoal, deleteGoal, addGoalContribution } = useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [contribGoal, setContribGoal] = useState<FinancialGoal | null>(null);

  // Create form
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GoalCategory>('emergency_reserve');
  const [target, setTarget] = useState('');
  const [current, setCurrent] = useState('0');
  const [goalCurrency, setGoalCurrency] = useState<CurrencyCode>('INR');
  const [targetDate, setTargetDate] = useState('2027-06-30');
  const [notes, setNotes] = useState('');

  // Manual contribution form
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(referenceDate);
  const [contribNote, setContribNote] = useState('');

  if (!db) return null;
  const datePref = db.settings.dateFormat;

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || Number(target) <= 0) return;
    addGoal({
      name,
      category,
      targetMajor: Number(target),
      currentMajor: Math.max(0, Number(current) || 0),
      currency: goalCurrency,
      targetDate,
      status: Number(current) >= Number(target) ? 'completed' : 'active',
      notes,
    });
    setCreateOpen(false);
    setName('');
    setTarget('');
    setCurrent('0');
    setNotes('');
  };

  const handleAddContrib = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal || Number(contribAmount) <= 0) return;
    addGoalContribution(contribGoal.id, Number(contribAmount), contribDate, contribNote);
    setContribGoal(null);
    setContribAmount('');
    setContribNote('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Financial Goals
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Track strategic reserves, equipment upgrades, and revenue targets. Goal contributions are tracked manually without creating bank transactions.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> New Goal
        </Button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="h-4 w-4 text-[var(--info)] shrink-0" />
        Logging progress here updates your milestone tracker only. Use Accounts → Transfer Funds if you also move real cash between bank accounts.
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {db.goals.map((g) => {
          const pct = calculatePercent(g.currentAmountMinor, g.targetAmountMinor) ?? 0;
          return (
            <Card key={g.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Target className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{g.name}</h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {g.category.replace('_', ' ')} · Target date: {formatDisplayDate(g.targetDate, datePref)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant={g.status === 'completed' ? 'positive' : 'accent'}>
                    {g.status}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => deleteGoal(g.id)}
                    className="p-1 rounded hover:bg-[var(--negative-soft)] text-[var(--text-secondary)] hover:text-[var(--negative)] cursor-pointer"
                    aria-label={`Delete ${g.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between text-xs tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatCurrency(g.currentAmountMinor, g.currency)}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    of {formatCurrency(g.targetAmountMinor, g.currency)} ({pct.toFixed(1)}%)
                  </span>
                </div>
                <ProgressBar percentage={pct} status={pct >= 100 ? 'healthy' : 'accent'} />
              </div>

              {g.notes && <p className="text-xs text-[var(--text-muted)]">{g.notes}</p>}

              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {g.contributions.length} manual contribution log(s)
                </span>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setContribGoal(g);
                    setContribDate(referenceDate);
                  }}
                >
                  <Plus className="h-3 w-3" /> Log Contribution
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Create Goal Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Financial Goal"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="goal-form">
              Create Goal
            </Button>
          </>
        }
      >
        <form id="goal-form" onSubmit={handleCreateGoal} className="space-y-3.5">
          <Input label="Goal Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as GoalCategory)}
              options={[
                { value: 'emergency_reserve', label: 'Emergency Business Reserve' },
                { value: 'equipment', label: 'Equipment Purchase' },
                { value: 'expansion', label: 'Business Expansion' },
                { value: 'revenue_target', label: 'Revenue Target' },
                { value: 'savings_target', label: 'Savings Target' },
              ]}
            />
            <Select
              label="Currency"
              value={goalCurrency}
              onChange={(e) => setGoalCurrency(e.target.value as CurrencyCode)}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'USD', label: 'USD ($)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Target Amount"
              type="number"
              min="1"
              step="0.01"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              required
            />
            <Input
              label="Starting Progress"
              type="number"
              min="0"
              step="0.01"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <Input
              label="Target Date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              required
            />
          </div>
          <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </form>
      </Modal>

      {/* Manual Contribution Modal */}
      <Modal
        open={contribGoal !== null}
        onClose={() => setContribGoal(null)}
        title={`Log Progress — ${contribGoal?.name ?? ''}`}
        description="Updates manual goal tracking only; does not modify bank balances or ledger transactions."
        footer={
          <>
            <Button variant="outline" onClick={() => setContribGoal(null)}>
              Cancel
            </Button>
            <Button type="submit" form="contrib-form">
              Add Contribution
            </Button>
          </>
        }
      >
        <form id="contrib-form" onSubmit={handleAddContrib} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={`Contribution Amount (${contribGoal?.currency ?? 'INR'})`}
              type="number"
              min="0.01"
              step="0.01"
              value={contribAmount}
              onChange={(e) => setContribAmount(e.target.value)}
              required
            />
            <Input
              label="Date"
              type="date"
              value={contribDate}
              onChange={(e) => setContribDate(e.target.value)}
              required
            />
          </div>
          <Input
            label="Note"
            value={contribNote}
            onChange={(e) => setContribNote(e.target.value)}
            placeholder="e.g., Q4 surplus milestone"
          />
        </form>
      </Modal>
    </div>
  );
};
