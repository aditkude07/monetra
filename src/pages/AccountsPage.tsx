import React, { useMemo, useState } from 'react';
import {
  Plus,
  ArrowLeftRight,
  Landmark,
  Archive,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { TransactionModal } from '@/components/transactions/TransactionModal';
import { formatCurrency, formatDisplayDate, fromMinorUnits } from '@/lib/finance/money';
import type { Account, AccountType, CurrencyCode } from '@/types/finance';

export const AccountsPage: React.FC = () => {
  const { db, accountBalances, addAccount, updateAccount, toggleArchiveAccount } = useApp();
  const [selectedAccountId, setSelectedAccountId] = useState<string>('acc-hdfc');
  const [transferOpen, setTransferOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<AccountType>('bank');
  const [formCurrency, setFormCurrency] = useState<CurrencyCode>('INR');
  const [formOpening, setFormOpening] = useState('0');
  const [formInstitution, setFormInstitution] = useState('');
  const [formMasked, setFormMasked] = useState('');

  const selectedHistory = useMemo(() => {
    if (!db) return [];
    return db.transactions
      .filter((t) => t.accountId === selectedAccountId || t.toAccountId === selectedAccountId)
      .slice(0, 25);
  }, [db, selectedAccountId]);

  if (!db) return null;

  const reportingCurrency = db.settings.reportingCurrency;
  const datePref = db.settings.dateFormat;

  const openCreateModal = () => {
    setEditingAccount(null);
    setFormName('');
    setFormType('bank');
    setFormCurrency(reportingCurrency);
    setFormOpening('0');
    setFormInstitution('');
    setFormMasked('');
    setAccountModalOpen(true);
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setFormName(acc.name);
    setFormType(acc.type);
    setFormCurrency(acc.currency);
    setFormOpening(String(fromMinorUnits(acc.openingBalanceMinor)));
    setFormInstitution(acc.institution ?? '');
    setFormMasked(acc.accountNumberMasked ?? '');
    setAccountModalOpen(true);
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    if (editingAccount) {
      updateAccount(editingAccount.id, {
        name: formName.trim(),
        type: formType,
        institution: formInstitution.trim() || undefined,
        accountNumberMasked: formMasked.trim() || undefined,
      });
    } else {
      addAccount({
        name: formName,
        type: formType,
        currency: formCurrency,
        openingBalanceMajor: Math.max(0, Number(formOpening) || 0),
        institution: formInstitution,
        accountNumberMasked: formMasked,
      });
    }
    setAccountModalOpen(false);
  };

  const selectedAccount = db.accounts.find((a) => a.id === selectedAccountId) ?? db.accounts[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Accounts
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Manual ledger balances across bank, savings, cash, and wallet accounts. Transfers never inflate business revenue or expenses.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setTransferOpen(true)}>
            <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer Funds
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" /> Add Account
          </Button>
        </div>
      </div>

      {/* Total Treasury Card */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Total Active Cash Across Accounts ({reportingCurrency})
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(accountBalances.totalReportingBalanceMinor, reportingCurrency)}
          </p>
        </div>
        <Badge variant="info">Manual Ledger Tracking (No Live Bank Sync)</Badge>
      </Card>

      {/* Account Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {accountBalances.items.map(({ account, nativeBalanceMinor, reportingBalanceMinor }) => {
          const isSelected = account.id === selectedAccount?.id;
          return (
            <Card
              key={account.id}
              hoverable
              onClick={() => setSelectedAccountId(account.id)}
              className={`p-4 cursor-pointer transition-all ${
                isSelected ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]' : ''
              } ${account.isArchived ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Landmark className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{account.name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {account.institution ?? account.type} {account.accountNumberMasked ?? ''}
                    </p>
                  </div>
                </div>
                <Badge variant={account.isArchived ? 'neutral' : 'accent'}>
                  {account.isArchived ? 'Archived' : account.type}
                </Badge>
              </div>

              <div className="mt-4">
                <p className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(nativeBalanceMinor, account.currency)}
                </p>
                {account.currency !== reportingCurrency && reportingBalanceMinor !== null && (
                  <p className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                    ≈ {formatCurrency(reportingBalanceMinor, reportingCurrency)}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Opening: {formatCurrency(account.openingBalanceMinor, account.currency)}</span>
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => openEditModal(account)}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                    aria-label={`Edit ${account.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleArchiveAccount(account.id)}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                    aria-label={account.isArchived ? `Restore ${account.name}` : `Archive ${account.name}`}
                  >
                    {account.isArchived ? (
                      <RotateCcw className="h-3.5 w-3.5" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Selected Account History */}
      {selectedAccount && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>{selectedAccount.name} — Transaction History</CardTitle>
            </div>
            <Badge variant="neutral">{selectedHistory.length} recent entries</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            {selectedHistory.map((tx) => {
              const isIncomingTransfer =
                tx.type === 'transfer' && tx.toAccountId === selectedAccount.id;
              const isPositive = tx.type === 'income' || isIncomingTransfer;
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">
                      {tx.description}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {formatDisplayDate(tx.date, datePref)} · {tx.type.toUpperCase()}
                    </p>
                  </div>
                  <span
                    className={`font-semibold tabular-nums ${
                      isPositive ? 'text-[var(--positive)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {isPositive ? '+' : '-'}
                    {formatCurrency(tx.amountMinor, tx.currency)}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Account Create/Edit Modal */}
      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editingAccount ? 'Edit Account' : 'Create Financial Account'}
        footer={
          <>
            <Button variant="outline" onClick={() => setAccountModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="account-form">
              {editingAccount ? 'Save Changes' : 'Create Account'}
            </Button>
          </>
        }
      >
        <form id="account-form" onSubmit={handleSaveAccount} className="space-y-4">
          <Input
            label="Account Name"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g., Kotak Operating Current"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Account Type"
              value={formType}
              onChange={(e) => setFormType(e.target.value as AccountType)}
              options={[
                { value: 'bank', label: 'Business Bank Account' },
                { value: 'savings', label: 'Savings Account' },
                { value: 'cash', label: 'Cash Account' },
                { value: 'wallet', label: 'Digital Wallet' },
                { value: 'other', label: 'Other Account' },
              ]}
            />
            <Select
              label="Currency"
              value={formCurrency}
              disabled={Boolean(editingAccount)}
              onChange={(e) => setFormCurrency(e.target.value as CurrencyCode)}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'USD', label: 'USD ($)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
              ]}
            />
          </div>
          {!editingAccount && (
            <Input
              label="Opening Balance"
              type="number"
              step="0.01"
              min="0"
              value={formOpening}
              onChange={(e) => setFormOpening(e.target.value)}
              required
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Institution"
              value={formInstitution}
              onChange={(e) => setFormInstitution(e.target.value)}
              placeholder="e.g., HDFC Bank"
            />
            <Input
              label="Account Mask"
              value={formMasked}
              onChange={(e) => setFormMasked(e.target.value)}
              placeholder="e.g., •••• 1234"
            />
          </div>
        </form>
      </Modal>

      <TransactionModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        defaultType="transfer"
      />
    </div>
  );
};
