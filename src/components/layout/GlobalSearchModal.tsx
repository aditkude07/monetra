import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ArrowLeftRight,
  FileText,
  Users,
  Landmark,
  Repeat,
  PieChart,
  Target,
  Compass,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useApp } from '@/context/AppContext';
import { formatCurrency } from '@/lib/finance/money';
import { computeInvoiceSummary } from '@/lib/finance/calculations';
import { cn } from '@/lib/utils';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  rightText?: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
}

const APP_PAGES: { label: string; route: string; keywords: string }[] = [
  { label: 'Dashboard', route: '/', keywords: 'overview kpi home' },
  { label: 'Transactions', route: '/transactions', keywords: 'ledger payments' },
  { label: 'Income', route: '/income', keywords: 'revenue earnings' },
  { label: 'Expenses', route: '/expenses', keywords: 'spending costs' },
  { label: 'Accounts', route: '/accounts', keywords: 'bank cash wallet transfer' },
  { label: 'Cash Flow & Forecasting', route: '/cash-flow', keywords: 'forecast scenario projection' },
  { label: 'Customers', route: '/customers', keywords: 'clients contacts' },
  { label: 'Invoices', route: '/invoices', keywords: 'billing receivables pdf' },
  { label: 'Budgets', route: '/budgets', keywords: 'limits allocation' },
  { label: 'Subscriptions', route: '/subscriptions', keywords: 'recurring saas renewals' },
  { label: 'Financial Goals', route: '/goals', keywords: 'targets reserves' },
  { label: 'Financial Reports', route: '/reports', keywords: 'csv pdf statements' },
  { label: 'AI Insights & Anomalies', route: '/ai-insights', keywords: 'gemini chat alerts' },
  { label: 'Settings', route: '/settings', keywords: 'profile theme currency fx' },
];

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open, onClose }) => {
  const { db, referenceDate } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const hits = useMemo<SearchHit[]>(() => {
    if (!db) return [];
    const q = query.trim().toLowerCase();
    const items: SearchHit[] = [];

    // Pages
    APP_PAGES.filter(
      (p) => !q || p.label.toLowerCase().includes(q) || p.keywords.includes(q)
    )
      .slice(0, q ? 4 : 3)
      .forEach((p) => {
        items.push({
          id: `page-${p.route}`,
          group: 'Pages',
          title: p.label,
          subtitle: p.route,
          route: p.route,
          icon: Compass,
        });
      });

    // Transactions
    db.transactions
      .filter(
        (t) =>
          !q ||
          t.description.toLowerCase().includes(q) ||
          (t.merchant?.toLowerCase().includes(q) ?? false) ||
          (t.paymentReference?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, q ? 4 : 3)
      .forEach((tx) => {
        items.push({
          id: `tx-${tx.id}`,
          group: 'Transactions',
          title: tx.description,
          subtitle: `${tx.date} · ${tx.merchant ?? tx.type}`,
          rightText: formatCurrency(tx.amountMinor, tx.currency),
          route: '/transactions',
          icon: ArrowLeftRight,
        });
      });

    // Invoices
    db.invoices
      .filter((i) => !q || i.invoiceNumber.toLowerCase().includes(q))
      .slice(0, q ? 4 : 2)
      .forEach((inv) => {
        const s = computeInvoiceSummary(inv, referenceDate);
        items.push({
          id: `inv-${inv.id}`,
          group: 'Invoices',
          title: inv.invoiceNumber,
          subtitle: s.status.replace('_', ' ').toUpperCase(),
          rightText: formatCurrency(s.totalMinor, inv.currency),
          route: '/invoices',
          icon: FileText,
        });
      });

    // Customers
    db.customers
      .filter(
        (c) =>
          !q ||
          c.company.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q)
      )
      .slice(0, q ? 3 : 2)
      .forEach((c) => {
        items.push({
          id: `cust-${c.id}`,
          group: 'Customers',
          title: c.company,
          subtitle: `${c.name} · ${c.email}`,
          rightText: c.currency,
          route: '/customers',
          icon: Users,
        });
      });

    // Accounts
    db.accounts
      .filter((a) => !q || a.name.toLowerCase().includes(q) || (a.institution?.toLowerCase().includes(q) ?? false))
      .slice(0, 3)
      .forEach((a) => {
        items.push({
          id: `acc-${a.id}`,
          group: 'Accounts',
          title: a.name,
          subtitle: a.institution ?? a.type,
          rightText: a.currency,
          route: '/accounts',
          icon: Landmark,
        });
      });

    // Subscriptions
    db.subscriptions
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.provider.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((s) => {
        items.push({
          id: `sub-${s.id}`,
          group: 'Subscriptions',
          title: s.name,
          subtitle: s.provider,
          rightText: `${formatCurrency(s.amountMinor, s.currency)}/${s.frequency}`,
          route: '/subscriptions',
          icon: Repeat,
        });
      });

    // Budgets
    if (q) {
      db.budgets
        .filter((b) => {
          const cat = db.categories.find((c) => c.id === b.categoryId);
          return cat?.name.toLowerCase().includes(q) || b.month.includes(q);
        })
        .slice(0, 3)
        .forEach((b) => {
          const cat = db.categories.find((c) => c.id === b.categoryId);
          items.push({
            id: `bud-${b.id}`,
            group: 'Budgets',
            title: `${cat?.name ?? 'Category'} Budget`,
            subtitle: b.month,
            rightText: formatCurrency(b.allocatedMinor, b.currency),
            route: '/budgets',
            icon: PieChart,
          });
        });

      // Goals
      db.goals
        .filter((g) => g.name.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((g) => {
          items.push({
            id: `goal-${g.id}`,
            group: 'Financial Goals',
            title: g.name,
            subtitle: `Target ${g.targetDate}`,
            rightText: formatCurrency(g.targetAmountMinor, g.currency),
            route: '/goals',
            icon: Target,
          });
        });
    }

    return items;
  }, [db, query, referenceDate]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const go = (route: string) => {
    setQuery('');
    onClose();
    navigate(route);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (hits.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % hits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = hits[selectedIndex];
      if (target) go(target.route);
    }
  };

  // Group hits for rendering while keeping flat index lookup
  const grouped = useMemo(() => {
    const map = new Map<string, { hit: SearchHit; flatIndex: number }[]>();
    hits.forEach((hit, idx) => {
      const list = map.get(hit.group) ?? [];
      list.push({ hit, flatIndex: idx });
      map.set(hit.group, list);
    });
    return Array.from(map.entries());
  }, [hits]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Search Monetra"
      description="Use ↑/↓ arrows and Enter to jump to records, budgets, goals, or pages."
      size="lg"
    >
      <div className="space-y-4" onKeyDown={handleKeyDown}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transactions, invoices, customers, budgets, goals, or pages..."
            className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="space-y-4 max-h-[55vh] overflow-y-auto">
          {hits.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
              No matching records or pages for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map(([groupName, groupItems]) => (
              <div key={groupName}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  {groupName}
                </p>
                <div className="space-y-0.5">
                  {groupItems.map(({ hit, flatIndex }) => {
                    const Icon = hit.icon;
                    const active = flatIndex === selectedIndex;
                    return (
                      <button
                        key={hit.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIndex)}
                        onClick={() => go(hit.route)}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left cursor-pointer transition-colors',
                          active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={cn(
                              'h-3.5 w-3.5 shrink-0',
                              active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
                            )}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                              {hit.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                              {hit.subtitle}
                            </p>
                          </div>
                        </div>
                        {hit.rightText && (
                          <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0 ml-3">
                            {hit.rightText}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
