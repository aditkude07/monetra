import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  Plus,
  Sun,
  Moon,
  Calendar,
  LogOut,
  Settings,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  FileText,
  ChevronDown,
  AlertCircle,
  CheckCheck,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import type { DateRangePreset } from '@/types/finance';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onQuickAddTransaction: (type: 'income' | 'expense' | 'transfer') => void;
}

const DATE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'this_month', label: 'This Month (Dec 2026)' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_year', label: 'Full Year 2026' },
  { value: 'all_time', label: 'All Time' },
];

export const TopHeader: React.FC<TopHeaderProps> = ({
  onOpenMobileMenu,
  onOpenSearch,
  onQuickAddTransaction,
}) => {
  const {
    db,
    theme,
    toggleTheme,
    datePreset,
    setDateRange,
    dateBounds,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    persistenceMode,
    signOut,
  } = useApp();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setQuickOpen(false);
        setProfileOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpenSearch]);

  const firstName = db?.profile.fullName.split(' ')[0] ?? 'Adit';
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const visibleNotifications = useMemo(
    () => (notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, notifFilter]
  );

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
      {/* Left: Mobile Trigger + Greeting + Reporting Period */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0 hidden sm:block">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Good afternoon, {firstName}
            </p>
            <Badge variant={persistenceMode === 'supabase' ? 'positive' : 'accent'}>
              {persistenceMode === 'supabase' ? 'Supabase Live' : 'Local Demo Mode'}
            </Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)] truncate">
            {db?.settings.businessName} · {dateBounds.label} ({dateBounds.startDate} to {dateBounds.endDate})
          </p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Global Date Range Selector */}
        <div className="relative hidden md:flex items-center">
          <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <select
            aria-label="Reporting period"
            value={datePreset}
            onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-8 pr-7 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
          >
            {DATE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {/* Global Search Button */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Global search"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Search...</span>
          <kbd className="hidden xl:inline-block rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
            Ctrl K
          </kbd>
        </button>

        {/* Quick Add Menu */}
        <div className="relative">
          <Button
            size="sm"
            onClick={() => {
              setQuickOpen((o) => !o);
              setNotifOpen(false);
              setProfileOpen(false);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Quick Add</span>
            <ChevronDown className="h-3 w-3 opacity-80" />
          </Button>
          {quickOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-modal)] z-50">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  onQuickAddTransaction('income');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowDownLeft className="h-3.5 w-3.5 text-[var(--positive)]" />
                Record Income
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  onQuickAddTransaction('expense');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--negative)]" />
                Record Expense
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  onQuickAddTransaction('transfer');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--info)]" />
                Account Transfer
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  navigate('/invoices');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Create Invoice
              </button>
            </div>
          )}
        </div>

        {/* Notification Center */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setQuickOpen(false);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[var(--warning)] text-[10px] font-bold text-slate-950 tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-88 max-w-[92vw] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)] z-50 overflow-hidden">
              <div className="border-b border-[var(--border-subtle)] px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Notifications
                  </span>
                  <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setNotifFilter('all')}
                      className={cn(
                        'rounded px-1.5 py-0.5 cursor-pointer',
                        notifFilter === 'all'
                          ? 'bg-[var(--bg-card)] font-medium text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      )}
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifFilter('unread')}
                      className={cn(
                        'rounded px-1.5 py-0.5 cursor-pointer',
                        notifFilter === 'unread'
                          ? 'bg-[var(--bg-card)] font-medium text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      )}
                    >
                      Unread ({unreadCount})
                    </button>
                  </div>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3 w-3" /> Mark all
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {visibleNotifications.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                    {notifFilter === 'unread'
                      ? 'All notifications have been read.'
                      : 'No notifications at this time.'}
                  </p>
                ) : (
                  visibleNotifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.id);
                        setNotifOpen(false);
                        navigate(n.route);
                      }}
                      className={cn(
                        'w-full px-4 py-3 text-left hover:bg-[var(--bg-hover)] flex items-start gap-2.5 cursor-pointer transition-colors',
                        !n.read && 'bg-[var(--accent-soft)]/25'
                      )}
                    >
                      {n.severity === 'positive' ? (
                        <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-[var(--positive)]" />
                      ) : (
                        <AlertCircle
                          className={cn(
                            'h-4 w-4 mt-0.5 shrink-0',
                            n.severity === 'critical'
                              ? 'text-[var(--negative)]'
                              : n.severity === 'warning'
                              ? 'text-[var(--warning)]'
                              : 'text-[var(--info)]'
                          )}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {n.title}
                          </p>
                          {!n.read && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)] leading-snug">
                          {n.message}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Profile Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
              setQuickOpen(false);
            }}
            aria-label="User profile menu"
            className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-1.5 pr-2.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-primary)]">
              {(db?.profile.fullName ?? 'AK')
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <span className="hidden lg:inline text-xs font-medium text-[var(--text-primary)]">
              {firstName}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-modal)] z-50">
              <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {db?.profile.fullName}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {db?.profile.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Workspace Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  signOut();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[var(--negative)] hover:bg-[var(--negative-soft)] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
