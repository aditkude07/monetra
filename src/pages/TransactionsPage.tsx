import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TransactionModal } from '@/components/transactions/TransactionModal';
import { downloadCsvFile } from '@/lib/finance/calculations';
import { formatCurrency, formatDisplayDate, fromMinorUnits } from '@/lib/finance/money';
import type { Transaction, TransactionType } from '@/types/finance';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 15;

export const TransactionsPage: React.FC = () => {
  const { db, dateBounds, deleteTransaction } = useApp();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [usePeriodFilter, setUsePeriodFilter] = useState(false);
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const filtered = useMemo(() => {
    if (!db) return [];
    const q = search.trim().toLowerCase();

    const list = db.transactions.filter((tx) => {
      if (usePeriodFilter && (tx.date < dateBounds.startDate || tx.date > dateBounds.endDate)) {
        return false;
      }
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (accountFilter !== 'all' && tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) {
        return false;
      }
      if (q) {
        const hit =
          tx.description.toLowerCase().includes(q) ||
          (tx.merchant?.toLowerCase().includes(q) ?? false) ||
          (tx.paymentReference?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount_desc') return b.amountMinor - a.amountMinor;
      if (sortBy === 'amount_asc') return a.amountMinor - b.amountMinor;
      return b.date.localeCompare(a.date);
    });
  }, [db, search, typeFilter, categoryFilter, accountFilter, usePeriodFilter, dateBounds, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  if (!db) return null;

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Type',
      'Description',
      'Merchant',
      'Category',
      'Account',
      'Currency',
      'Amount',
      'Status',
      'Reference',
    ];
    const rows = filtered.map((tx) => {
      const cat = db.categories.find((c) => c.id === tx.categoryId)?.name ?? (tx.type === 'transfer' ? 'Transfer' : '');
      const acc = db.accounts.find((a) => a.id === tx.accountId)?.name ?? '';
      return [
        tx.date,
        tx.type,
        tx.description,
        tx.merchant ?? '',
        cat,
        acc,
        tx.currency,
        fromMinorUnits(tx.amountMinor).toFixed(2),
        tx.status,
        tx.paymentReference ?? '',
      ];
    });
    downloadCsvFile(`monetra-transactions-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Transactions
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Unified general ledger across income, operating expenses, and internal transfers ({filtered.length} records).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Transaction
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search description, merchant, ref..."
              className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by transaction type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'all' | TransactionType);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
            <option value="transfer">Transfer</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Categories</option>
            {db.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by account"
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Accounts</option>
            {db.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Sort transactions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-9 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 text-xs text-[var(--text-primary)]"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
            </select>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={usePeriodFilter}
              onChange={(e) => {
                setUsePeriodFilter(e.target.checked);
                setPage(1);
              }}
              className="rounded border-[var(--border-subtle)] accent-[var(--accent-primary)]"
            />
            Restrict to active reporting period ({dateBounds.label})
          </label>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <ArrowUpDown className="h-3 w-3" /> Showing {pageItems.length} of {filtered.length}
          </span>
        </div>
      </Card>

      {/* Transactions Table */}
      {pageItems.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-5 w-5" />}
          title="No matching transactions"
          description="Adjust your search or filters, or record a new transaction."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add Transaction
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Transaction</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Account</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {pageItems.map((tx) => {
                  const cat = db.categories.find((c) => c.id === tx.categoryId);
                  const acc = db.accounts.find((a) => a.id === tx.accountId);
                  const toAcc = tx.toAccountId
                    ? db.accounts.find((a) => a.id === tx.toAccountId)
                    : undefined;

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-[var(--bg-hover)]/60 transition-colors"
                    >
                      <td className="py-3 px-3 whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                        {formatDisplayDate(tx.date, datePref)}
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                              tx.type === 'income'
                                ? 'bg-[var(--positive-soft)] text-[var(--positive)]'
                                : tx.type === 'expense'
                                ? 'bg-[var(--negative-soft)] text-[var(--negative)]'
                                : 'bg-[var(--info-soft)] text-[var(--info)]'
                            )}
                          >
                            {tx.type === 'income' ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : tx.type === 'expense' ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--text-primary)] truncate">
                              {tx.description}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {tx.merchant ?? (tx.paymentReference ? `Ref: ${tx.paymentReference}` : tx.type)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {tx.type === 'transfer' ? (
                          <Badge variant="info">Transfer</Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat?.color ?? '#64748B' }}
                            />
                            {cat?.name ?? 'Uncategorized'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                        {tx.type === 'transfer' && toAcc
                          ? `${acc?.name ?? ''} → ${toAcc.name}`
                          : acc?.name ?? 'Unknown'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge variant={tx.status === 'cleared' ? 'positive' : 'warning'}>
                          {tx.status}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          'py-3 px-3 whitespace-nowrap text-right font-semibold tabular-nums',
                          tx.type === 'income'
                            ? 'text-[var(--positive)]'
                            : tx.type === 'expense'
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--info)]'
                        )}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatCurrency(tx.amountMinor, tx.currency)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setModalOpen(true);
                            }}
                            aria-label={`Edit ${tx.description}`}
                            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            aria-label={`Delete ${tx.description}`}
                            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--negative-soft)] hover:text-[var(--negative)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <TransactionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        editingTransaction={editingTx}
      />

      <ConfirmDialog
        open={deletingTx !== null}
        onClose={() => setDeletingTx(null)}
        onConfirm={() => {
          if (deletingTx) deleteTransaction(deletingTx.id);
        }}
        title="Delete Transaction"
        message={`Are you sure you want to permanently delete "${deletingTx?.description ?? ''}"? Account balances and period totals will recalculate immediately.`}
        confirmLabel="Delete"
      />
    </div>
  );
};
