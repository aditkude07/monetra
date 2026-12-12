import React, { useMemo, useState } from 'react';
import { Plus, Repeat, Calendar, Trash2, CheckCircle2, Ban, RotateCcw } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { normalizeSubscriptionCost } from '@/lib/finance/calculations';
import { convertAmountMinor } from '@/lib/finance/currency';
import { addMinor, formatCurrency, formatDisplayDate } from '@/lib/finance/money';
import type { BillingFrequency, CurrencyCode } from '@/types/finance';

export const SubscriptionsPage: React.FC = () => {
  const {
    db,
    referenceDate,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    recordSubscriptionPayment,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [categoryId, setCategoryId] = useState('cat-exp-software');
  const [amount, setAmount] = useState('');
  const [subCurrency, setSubCurrency] = useState<CurrencyCode>('USD');
  const [frequency, setFrequency] = useState<BillingFrequency>('monthly');
  const [nextBillingDate, setNextBillingDate] = useState('2026-12-20');
  const [accountId, setAccountId] = useState('acc-wise');

  const reportingCurrency = db?.settings.reportingCurrency ?? 'INR';
  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const summary = useMemo(() => {
    if (!db) return { monthlyMinor: 0, annualMinor: 0, activeCount: 0, upcoming14Count: 0 };
    let monthlyMinor = 0;
    let annualMinor = 0;
    let activeCount = 0;
    let upcoming14Count = 0;
    const refMs = Date.parse(`${referenceDate}T00:00:00Z`);

    for (const sub of db.subscriptions) {
      if (sub.status !== 'active') continue;
      activeCount += 1;
      const diffDays = (Date.parse(`${sub.nextBillingDate}T00:00:00Z`) - refMs) / 86_400_000;
      if (diffDays >= 0 && diffDays <= 14) upcoming14Count += 1;

      const norm = normalizeSubscriptionCost(sub.amountMinor, sub.frequency);
      const mConv = convertAmountMinor(norm.monthlyMinor, sub.currency, reportingCurrency, db.exchangeRates);
      const aConv = convertAmountMinor(norm.annualMinor, sub.currency, reportingCurrency, db.exchangeRates);
      if (mConv.ok) monthlyMinor = addMinor(monthlyMinor, mConv.amountMinor);
      if (aConv.ok) annualMinor = addMinor(annualMinor, aConv.amountMinor);
    }

    return { monthlyMinor, annualMinor, activeCount, upcoming14Count };
  }, [db, reportingCurrency, referenceDate]);

  if (!db) return null;

  const expenseCats = db.categories.filter((c) => c.kind === 'expense');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !provider.trim() || Number(amount) <= 0) return;
    addSubscription({
      name,
      provider,
      categoryId,
      amountMajor: Number(amount),
      currency: subCurrency,
      frequency,
      nextBillingDate,
      accountId,
      status: 'active',
    });
    setModalOpen(false);
    setName('');
    setProvider('');
    setAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Subscriptions
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Scheduled recurring expenses. Renewals do not alter confirmed ledger expenses until you explicitly log a payment.
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Add Subscription
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Estimated Monthly Run-Rate</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(summary.monthlyMinor, reportingCurrency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Estimated Annualized Spend</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(summary.annualMinor, reportingCurrency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Active Subscriptions</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--accent-primary)]">
            {summary.activeCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-secondary)]">Renewing Within 14 Days</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--warning)]">
            {summary.upcoming14Count}
          </p>
        </Card>
      </div>

      {/* Subscription Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {db.subscriptions.map((sub) => {
          const norm = normalizeSubscriptionCost(sub.amountMinor, sub.frequency);
          const acc = db.accounts.find((a) => a.id === sub.accountId);
          return (
            <Card
              key={sub.id}
              className={`p-4 flex flex-col justify-between gap-4 ${
                sub.status === 'cancelled' ? 'opacity-65' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                      <Repeat className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{sub.name}</h3>
                      <p className="text-[11px] text-[var(--text-secondary)]">{sub.provider}</p>
                    </div>
                  </div>
                  <Badge variant={sub.status === 'active' ? 'positive' : 'neutral'}>
                    {sub.status}
                  </Badge>
                </div>

                <div className="flex items-baseline justify-between pt-2">
                  <span className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(sub.amountMinor, sub.currency)}
                    <span className="text-xs font-normal text-[var(--text-muted)]">
                      {' '}
                      / {sub.frequency}
                    </span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                    ~{formatCurrency(norm.annualMinor, sub.currency)}/yr
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    Next: {formatDisplayDate(sub.nextBillingDate, datePref)}
                  </span>
                  <span>{acc?.name ?? ''}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                {sub.status === 'active' ? (
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => recordSubscriptionPayment(sub.id)}
                  >
                    <CheckCircle2 className="h-3 w-3 text-[var(--positive)]" />
                    Log Payment
                  </Button>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">Cancelled</span>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateSubscription(sub.id, {
                        status: sub.status === 'active' ? 'cancelled' : 'active',
                      })
                    }
                    className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                    title={sub.status === 'active' ? 'Cancel subscription' : 'Reactivate'}
                  >
                    {sub.status === 'active' ? (
                      <Ban className="h-3.5 w-3.5" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSubscription(sub.id)}
                    className="p-1.5 rounded hover:bg-[var(--negative-soft)] text-[var(--text-secondary)] hover:text-[var(--negative)] cursor-pointer"
                    aria-label={`Delete ${sub.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Recurring Subscription"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="subscription-form">
              Save Subscription
            </Button>
          </>
        }
      >
        <form id="subscription-form" onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Service Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input label="Provider" value={provider} onChange={(e) => setProvider(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <Select
              label="Currency"
              value={subCurrency}
              onChange={(e) => setSubCurrency(e.target.value as CurrencyCode)}
              options={[
                { value: 'USD', label: 'USD ($)' },
                { value: 'INR', label: 'INR (₹)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
              ]}
            />
            <Select
              label="Frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as BillingFrequency)}
              options={[
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'quarterly', label: 'Quarterly' },
                { value: 'yearly', label: 'Yearly' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Next Billing Date"
              type="date"
              value={nextBillingDate}
              onChange={(e) => setNextBillingDate(e.target.value)}
              required
            />
            <Select
              label="Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={expenseCats.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              label="Payment Account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              options={db.accounts
                .filter((a) => !a.isArchived)
                .map((a) => ({ value: a.id, label: a.name }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
