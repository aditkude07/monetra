import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AppProvider, useApp } from '@/context/AppContext';
import { AppShell } from '@/components/layout/AppShell';
import { AuthPage } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { Skeleton } from '@/components/ui/Skeleton';

// Route-level code splitting for secondary pages to keep initial bundle snappy
const TransactionsPage = lazy(() =>
  import('@/pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage }))
);
const IncomePage = lazy(() =>
  import('@/pages/IncomePage').then((m) => ({ default: m.IncomePage }))
);
const ExpensesPage = lazy(() =>
  import('@/pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
);
const AccountsPage = lazy(() =>
  import('@/pages/AccountsPage').then((m) => ({ default: m.AccountsPage }))
);
const CashFlowPage = lazy(() =>
  import('@/pages/CashFlowPage').then((m) => ({ default: m.CashFlowPage }))
);
const CustomersPage = lazy(() =>
  import('@/pages/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const InvoicesPage = lazy(() =>
  import('@/pages/InvoicesPage').then((m) => ({ default: m.InvoicesPage }))
);
const BudgetsPage = lazy(() =>
  import('@/pages/BudgetsPage').then((m) => ({ default: m.BudgetsPage }))
);
const SubscriptionsPage = lazy(() =>
  import('@/pages/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage }))
);
const GoalsPage = lazy(() =>
  import('@/pages/GoalsPage').then((m) => ({ default: m.GoalsPage }))
);
const ReportsPage = lazy(() =>
  import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const AIInsightsPage = lazy(() =>
  import('@/pages/AIInsightsPage').then((m) => ({ default: m.AIInsightsPage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const PageLoader: React.FC = () => (
  <div className="space-y-4">
    <Skeleton className="h-8 w-48" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
    </div>
    <Skeleton className="h-72" />
  </div>
);

const AppRoutes: React.FC = () => {
  const { isLoading, isAuthenticated, theme } = useApp();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-main)] p-8 max-w-6xl mx-auto">
        <PageLoader />
      </div>
    );
  }

  return (
    <>
      <Toaster
        theme={theme}
        position="bottom-right"
        richColors
        toastOptions={{
          style: {
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
          },
        }}
      />
      <Routes>
        {!isAuthenticated ? (
          <>
            <Route path="/auth" element={<AuthPage />} />
            <Route path="*" element={<Navigate to="/auth" replace />} />
          </>
        ) : (
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route
              path="/transactions"
              element={
                <Suspense fallback={<PageLoader />}>
                  <TransactionsPage />
                </Suspense>
              }
            />
            <Route
              path="/income"
              element={
                <Suspense fallback={<PageLoader />}>
                  <IncomePage />
                </Suspense>
              }
            />
            <Route
              path="/expenses"
              element={
                <Suspense fallback={<PageLoader />}>
                  <ExpensesPage />
                </Suspense>
              }
            />
            <Route
              path="/accounts"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AccountsPage />
                </Suspense>
              }
            />
            <Route
              path="/cash-flow"
              element={
                <Suspense fallback={<PageLoader />}>
                  <CashFlowPage />
                </Suspense>
              }
            />
            <Route
              path="/customers"
              element={
                <Suspense fallback={<PageLoader />}>
                  <CustomersPage />
                </Suspense>
              }
            />
            <Route
              path="/invoices"
              element={
                <Suspense fallback={<PageLoader />}>
                  <InvoicesPage />
                </Suspense>
              }
            />
            <Route
              path="/budgets"
              element={
                <Suspense fallback={<PageLoader />}>
                  <BudgetsPage />
                </Suspense>
              }
            />
            <Route
              path="/subscriptions"
              element={
                <Suspense fallback={<PageLoader />}>
                  <SubscriptionsPage />
                </Suspense>
              }
            />
            <Route
              path="/goals"
              element={
                <Suspense fallback={<PageLoader />}>
                  <GoalsPage />
                </Suspense>
              }
            />
            <Route
              path="/reports"
              element={
                <Suspense fallback={<PageLoader />}>
                  <ReportsPage />
                </Suspense>
              }
            />
            <Route
              path="/ai-insights"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AIInsightsPage />
                </Suspense>
              }
            />
            <Route
              path="/settings"
              element={
                <Suspense fallback={<PageLoader />}>
                  <SettingsPage />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        )}
      </Routes>
    </>
  );
};

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
