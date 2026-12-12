import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ArrowLeftRight,
  TrendingUp,
  TrendingDown,
  Landmark,
  Waves,
  Users,
  FileText,
  PieChart,
  Repeat,
  Target,
  BarChart3,
  Sparkles,
  Settings,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useApp } from '@/context/AppContext';
import { MonetraLogo } from '@/components/brand/MonetraLogo';
import { Badge } from '@/components/ui/Badge';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'OVERVIEW',
    items: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard }],
  },
  {
    title: 'MONEY',
    items: [
      { label: 'Transactions', to: '/transactions', icon: ArrowLeftRight },
      { label: 'Income', to: '/income', icon: TrendingUp },
      { label: 'Expenses', to: '/expenses', icon: TrendingDown },
      { label: 'Accounts', to: '/accounts', icon: Landmark },
      { label: 'Cash Flow', to: '/cash-flow', icon: Waves },
    ],
  },
  {
    title: 'RELATIONSHIPS',
    items: [
      { label: 'Customers', to: '/customers', icon: Users },
      { label: 'Invoices', to: '/invoices', icon: FileText },
    ],
  },
  {
    title: 'PLANNING',
    items: [
      { label: 'Budgets', to: '/budgets', icon: PieChart },
      { label: 'Subscriptions', to: '/subscriptions', icon: Repeat },
      { label: 'Financial Goals', to: '/goals', icon: Target },
    ],
  },
  {
    title: 'INTELLIGENCE',
    items: [
      { label: 'Financial Reports', to: '/reports', icon: BarChart3 },
      { label: 'AI Insights', to: '/ai-insights', icon: Sparkles },
    ],
  },
  {
    title: 'MANAGEMENT',
    items: [{ label: 'Settings', to: '/settings', icon: Settings }],
  },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { db, theme, toggleTheme, persistenceMode } = useApp();
  const location = useLocation();

  const renderContent = (isMobile = false) => {
    const isCompact = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none">
        {/* Brand Header */}
        <div
          className={cn(
            'flex h-16 items-center border-b border-[var(--border-subtle)] px-4 shrink-0',
            isCompact ? 'justify-center px-2' : 'justify-between'
          )}
        >
          <NavLink to="/" onClick={onCloseMobile} className="focus:outline-none">
            <MonetraLogo showWordmark={!isCompact} size="sm" />
          </NavLink>
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              {!isCompact && (
                <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.to === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(item.to);

                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onCloseMobile}
                      title={isCompact ? item.label : undefined}
                      className={cn(
                        'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors duration-150',
                        isCompact && 'justify-center px-2',
                        isActive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {isActive && (
                        <span
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                        )}
                      />
                      {!isCompact && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {item.badge && (
                            <Badge variant="info" className="text-[10px] px-1.5 py-0">
                              {item.badge}
                            </Badge>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Workspace & Controls */}
        <div className="border-t border-[var(--border-subtle)] p-3 space-y-2.5 shrink-0">
          {!isCompact && db && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {db.settings.businessName}
                </span>
                <Badge variant={persistenceMode === 'supabase' ? 'positive' : 'accent'}>
                  {persistenceMode === 'supabase' ? 'Cloud' : 'Demo'}
                </Badge>
              </div>
              <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)] truncate">
                {db.profile.fullName} · {db.settings.reportingCurrency}
              </p>
            </div>
          )}

          <div
            className={cn(
              'flex items-center gap-1.5',
              isCompact ? 'flex-col' : 'justify-between'
            )}
          >
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className={cn(
                'flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer',
                !isCompact && 'flex-1 justify-center'
              )}
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {!isCompact && <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>}
            </button>

            {!isMobile && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
                title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
                className="flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {isCompact ? (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-all duration-200 no-print',
          collapsed ? 'w-[68px]' : 'w-[252px]'
        )}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[268px] max-w-[85vw] h-full">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
