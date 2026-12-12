import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type {
  Account,
  AppDatabase,
  Budget,
  Customer,
  DateRangePreset,
  ExchangeRate,
  FinancialGoal,
  Invoice,
  InvoicePayment,
  PlannedCashFlowItem,
  Subscription,
  ThemeMode,
  Transaction,
  UserProfile,
  UserSettings,
} from '@/types/finance';
import { createRepository } from '@/lib/persistence/supabaseRepository';
import { IndexedDbRepository } from '@/lib/persistence/indexedDbRepository';
import type { PersistenceMode } from '@/lib/persistence/repository';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  computeAccountBalances,
  computeBudgetStatuses,
  computeInvoiceSummary,
  computeMonthlyCashFlow,
  computePeriodMetrics,
  computeRuleBasedObservations,
  resolveDateBounds,
  validateInvoicePayment,
  type AccountBalanceSummary,
  type BudgetStatus,
  type DateBounds,
  type FinancialObservation,
  type MonthlyCashFlowPoint,
  type PeriodMetrics,
} from '@/lib/finance/calculations';
import { convertAmountMinor } from '@/lib/finance/currency';
import { addMinor, toMinorUnits } from '@/lib/finance/money';
import { DEMO_REFERENCE_DATE } from '@/lib/seed/monetraStudioSeed';
import { detectFinancialAnomalies, type FinancialAnomaly } from '@/lib/finance/anomalies';
import { computeCashFlowForecast, type CashFlowForecastResult } from '@/lib/finance/forecasting';
import { buildNotifications, type AppNotification } from '@/lib/finance/notifications';

const AUTH_SESSION_KEY = 'monetra_demo_session';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface TransactionInput {
  type: Transaction['type'];
  date: string;
  description: string;
  merchant?: string;
  categoryId?: string;
  accountId: string;
  toAccountId?: string;
  currency: Transaction['currency'];
  amountMajor: number;
  appliedExchangeRate?: number;
  status: Transaction['status'];
  paymentReference?: string;
  notes?: string;
  subscriptionId?: string;
}

export interface InvoiceInput {
  invoiceNumber: string;
  customerId: string;
  issueDate: string;
  dueDate: string;
  currency: Invoice['currency'];
  lineItems: { id: string; description: string; quantity: number; unitPriceMajor: number }[];
  discountMajor: number;
  taxRatePercent: number;
  notes?: string;
  isDraft: boolean;
}

interface AppContextValue {
  isLoading: boolean;
  persistenceMode: PersistenceMode;
  isAuthenticated: boolean;
  db: AppDatabase | null;
  theme: ThemeMode;
  datePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  dateBounds: DateBounds;
  referenceDate: string;

  // Derived financial aggregates
  accountBalances: {
    items: AccountBalanceSummary[];
    totalReportingBalanceMinor: number;
    missingRatePairs: string[];
  };
  periodMetrics: PeriodMetrics;
  monthlyCashFlow: MonthlyCashFlowPoint[];
  currentMonthBudgets: BudgetStatus[];
  observations: FinancialObservation[];
  anomalies: FinancialAnomaly[];
  notifications: AppNotification[];
  baseForecast90d: CashFlowForecastResult | null;

  // Auth & Theme & Date Range
  authMode: 'local-demo' | 'cloud';
  isCloudConfigured: boolean;
  signInDemo: (email?: string, name?: string) => void;
  signInCloud: (email: string, password: string) => Promise<boolean>;
  signUpCloud: (email: string, password: string, fullName: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  signOut: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setDateRange: (preset: DateRangePreset, customStart?: string, customEnd?: string) => void;

  // CRUD actions
  addTransaction: (input: TransactionInput) => Transaction | null;
  updateTransaction: (id: string, input: TransactionInput) => boolean;
  deleteTransaction: (id: string) => void;

  addAccount: (input: {
    name: string;
    type: Account['type'];
    currency: Account['currency'];
    openingBalanceMajor: number;
    institution?: string;
    accountNumberMasked?: string;
  }) => void;
  updateAccount: (id: string, patch: Partial<Omit<Account, 'id' | 'createdAt'>>) => void;
  toggleArchiveAccount: (id: string) => void;

  addCustomer: (input: Omit<Customer, 'id' | 'isArchived' | 'createdAt'>) => Customer;
  updateCustomer: (id: string, patch: Partial<Omit<Customer, 'id' | 'createdAt'>>) => void;
  toggleArchiveCustomer: (id: string) => void;

  addInvoice: (input: InvoiceInput) => Invoice;
  updateInvoice: (id: string, input: InvoiceInput) => void;
  cancelInvoice: (id: string) => void;
  finalizeInvoice: (id: string) => void;
  recordInvoicePayment: (
    invoiceId: string,
    input: {
      date: string;
      amountMajor: number;
      accountId: string;
      reference: string;
      notes?: string;
    }
  ) => boolean;

  addSubscription: (input: {
    name: string;
    provider: string;
    categoryId: string;
    amountMajor: number;
    currency: Subscription['currency'];
    frequency: Subscription['frequency'];
    nextBillingDate: string;
    accountId: string;
    status: Subscription['status'];
    notes?: string;
  }) => void;
  updateSubscription: (id: string, patch: Partial<Omit<Subscription, 'id' | 'createdAt'>>) => void;
  deleteSubscription: (id: string) => void;
  recordSubscriptionPayment: (subscriptionId: string, paymentDate?: string) => void;

  upsertBudget: (input: {
    categoryId: string;
    month: string;
    allocatedMajor: number;
    currency: Budget['currency'];
    notes?: string;
  }) => void;
  deleteBudget: (id: string) => void;

  addGoal: (input: {
    name: string;
    category: FinancialGoal['category'];
    targetMajor: number;
    currentMajor: number;
    currency: FinancialGoal['currency'];
    targetDate: string;
    status: FinancialGoal['status'];
    notes?: string;
  }) => void;
  updateGoal: (id: string, patch: Partial<Omit<FinancialGoal, 'id' | 'createdAt'>>) => void;
  deleteGoal: (id: string) => void;
  addGoalContribution: (goalId: string, amountMajor: number, date: string, note?: string) => void;

  addExchangeRate: (input: Omit<ExchangeRate, 'id'>) => void;
  deleteExchangeRate: (id: string) => void;

  updateSettings: (patch: Partial<UserSettings>) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  resetDemoData: () => Promise<void>;

  dismissAnomaly: (id: string) => void;
  restoreDismissedAnomalies: () => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  addPlannedCashFlowItem: (input: {
    type: PlannedCashFlowItem['type'];
    title: string;
    amountMajor: number;
    currency: PlannedCashFlowItem['currency'];
    expectedDate: string;
    notes?: string;
  }) => void;
  deletePlannedCashFlowItem: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const localRepository = useMemo(() => new IndexedDbRepository(), []);
  const cloudRepository = useMemo(() => createRepository(), []);
  const [authMode, setAuthMode] = useState<'local-demo' | 'cloud'>('local-demo');
  const repository = authMode === 'cloud' ? cloudRepository : localRepository;

  const [db, setDb] = useState<AppDatabase | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTH_SESSION_KEY) !== 'signed_out';
    } catch {
      return true;
    }
  });
  const [datePreset, setDatePreset] = useState<DateRangePreset>('this_year');
  const [customStartDate, setCustomStartDate] = useState('2026-01-01');
  const [customEndDate, setCustomEndDate] = useState(DEMO_REFERENCE_DATE);

  const referenceDate = DEMO_REFERENCE_DATE;

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session) return;
      setAuthMode('cloud');
      setIsAuthenticated(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session) {
        setAuthMode('cloud');
        setIsAuthenticated(true);
      } else if (authMode === 'cloud') {
        setAuthMode('local-demo');
        setIsAuthenticated(false);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [authMode]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    repository
      .loadDatabase()
      .then((loaded) => {
        if (!active) return;
        setDb(loaded);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setIsLoading(false);
        toast.error('Failed to load workspace storage.');
      });
    return () => {
      active = false;
    };
  }, [repository]);

  const theme: ThemeMode = db?.settings.theme ?? 'dark';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    root.style.colorScheme = theme;
    try {
      localStorage.setItem('monetra_theme', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  const mutateDb = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase) => {
      setDb((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        void repository.saveDatabase(next);
        return next;
      });
    },
    [repository]
  );

  const signInDemo = useCallback(
    (email?: string, name?: string) => {
      setAuthMode('local-demo');
      try {
        localStorage.setItem(AUTH_SESSION_KEY, 'active');
      } catch {
        // ignore
      }
      if (email || name) {
        mutateDb((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            email: email?.trim() || prev.profile.email,
            fullName: name?.trim() || prev.profile.fullName,
          },
        }));
      }
      setIsAuthenticated(true);
      toast.success('Entered Monetra Local Demo Workspace');
    },
    [mutateDb]
  );

  const signInCloud = useCallback(async (email: string, password: string): Promise<boolean> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error('Cloud authentication is not configured yet.');
      return false;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      toast.error(error.message);
      return false;
    }
    setAuthMode('cloud');
    setIsAuthenticated(true);
    toast.success('Signed in to Monetra Cloud Workspace');
    return true;
  }, []);

  const signUpCloud = useCallback(
    async (email: string, password: string, fullName: string): Promise<boolean> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        toast.error('Cloud authentication is not configured yet.');
        return false;
      }
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (error) {
        toast.error(error.message);
        return false;
      }
      toast.success('Verification email sent. Check your inbox to confirm your account.');
      return true;
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error('Cloud password reset requires Supabase configuration.');
      return false;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) {
      toast.error(error.message);
      return false;
    }
    toast.success('Password reset instructions sent to your email.');
    return true;
  }, []);

  const signOut = useCallback(() => {
    const supabase = getSupabaseClient();
    if (authMode === 'cloud' && supabase) {
      void supabase.auth.signOut();
    }
    setAuthMode('local-demo');
    try {
      localStorage.setItem(AUTH_SESSION_KEY, 'signed_out');
    } catch {
      // ignore
    }
    setIsAuthenticated(false);
    toast.info('Signed out of workspace');
  }, [authMode]);

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      mutateDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, theme: nextTheme },
      }));
    },
    [mutateDb]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const setDateRange = useCallback(
    (preset: DateRangePreset, customStart?: string, customEnd?: string) => {
      setDatePreset(preset);
      if (customStart) setCustomStartDate(customStart);
      if (customEnd) setCustomEndDate(customEnd);
    },
    []
  );

  const addTransaction = useCallback(
    (input: TransactionInput): Transaction | null => {
      if (!db) return null;
      const amountMinor = toMinorUnits(input.amountMajor);
      const reportingCurrency = db.settings.reportingCurrency;
      let conversionFields: Partial<Transaction> = {};

      if (input.currency !== reportingCurrency) {
        if (input.appliedExchangeRate && input.appliedExchangeRate > 0) {
          conversionFields = {
            appliedExchangeRate: input.appliedExchangeRate,
            exchangeRateDate: input.date,
            convertedCurrency: reportingCurrency,
            convertedAmountMinor: Math.round(amountMinor * input.appliedExchangeRate),
          };
        } else {
          const conv = convertAmountMinor(
            amountMinor,
            input.currency,
            reportingCurrency,
            db.exchangeRates,
            input.date
          );
          if (conv.ok) {
            conversionFields = {
              appliedExchangeRate: conv.appliedRate,
              exchangeRateDate: input.date,
              convertedCurrency: reportingCurrency,
              convertedAmountMinor: conv.amountMinor,
            };
          }
        }
      }

      const newTx: Transaction = {
        id: createId('tx'),
        type: input.type,
        date: input.date,
        description: input.description.trim(),
        merchant: input.merchant?.trim() || undefined,
        categoryId: input.type === 'transfer' ? undefined : input.categoryId,
        accountId: input.accountId,
        toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
        currency: input.currency,
        amountMinor,
        ...conversionFields,
        status: input.status,
        paymentReference: input.paymentReference?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        subscriptionId: input.subscriptionId,
        createdAt: new Date().toISOString(),
      };

      mutateDb((prev) => ({
        ...prev,
        transactions: [newTx, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
      }));
      toast.success(
        input.type === 'transfer' ? 'Account transfer recorded' : 'Transaction saved'
      );
      return newTx;
    },
    [db, mutateDb]
  );

  const updateTransaction = useCallback(
    (id: string, input: TransactionInput): boolean => {
      if (!db) return false;
      const amountMinor = toMinorUnits(input.amountMajor);
      const reportingCurrency = db.settings.reportingCurrency;
      let conversionFields: Partial<Transaction> = {
        appliedExchangeRate: undefined,
        exchangeRateDate: undefined,
        convertedCurrency: undefined,
        convertedAmountMinor: undefined,
      };

      if (input.currency !== reportingCurrency) {
        if (input.appliedExchangeRate && input.appliedExchangeRate > 0) {
          conversionFields = {
            appliedExchangeRate: input.appliedExchangeRate,
            exchangeRateDate: input.date,
            convertedCurrency: reportingCurrency,
            convertedAmountMinor: Math.round(amountMinor * input.appliedExchangeRate),
          };
        } else {
          const conv = convertAmountMinor(
            amountMinor,
            input.currency,
            reportingCurrency,
            db.exchangeRates,
            input.date
          );
          if (conv.ok) {
            conversionFields = {
              appliedExchangeRate: conv.appliedRate,
              exchangeRateDate: input.date,
              convertedCurrency: reportingCurrency,
              convertedAmountMinor: conv.amountMinor,
            };
          }
        }
      }

      mutateDb((prev) => ({
        ...prev,
        transactions: prev.transactions
          .map((t) =>
            t.id === id
              ? {
                  ...t,
                  type: input.type,
                  date: input.date,
                  description: input.description.trim(),
                  merchant: input.merchant?.trim() || undefined,
                  categoryId: input.type === 'transfer' ? undefined : input.categoryId,
                  accountId: input.accountId,
                  toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
                  currency: input.currency,
                  amountMinor,
                  ...conversionFields,
                  status: input.status,
                  paymentReference: input.paymentReference?.trim() || undefined,
                  notes: input.notes?.trim() || undefined,
                }
              : t
          )
          .sort((a, b) => b.date.localeCompare(a.date)),
      }));
      toast.success('Transaction updated');
      return true;
    },
    [db, mutateDb]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      mutateDb((prev) => {
        const target = prev.transactions.find((t) => t.id === id);
        let invoices = prev.invoices;
        if (target?.invoiceId && target?.invoicePaymentId) {
          invoices = prev.invoices.map((inv) =>
            inv.id === target.invoiceId
              ? {
                  ...inv,
                  payments: inv.payments.filter((p) => p.id !== target.invoicePaymentId),
                }
              : inv
          );
        }
        return {
          ...prev,
          invoices,
          transactions: prev.transactions.filter((t) => t.id !== id),
        };
      });
      toast.success('Transaction deleted');
    },
    [mutateDb]
  );

  const addAccount = useCallback(
    (input: {
      name: string;
      type: Account['type'];
      currency: Account['currency'];
      openingBalanceMajor: number;
      institution?: string;
      accountNumberMasked?: string;
    }) => {
      const acc: Account = {
        id: createId('acc'),
        name: input.name.trim(),
        type: input.type,
        currency: input.currency,
        openingBalanceMinor: toMinorUnits(input.openingBalanceMajor),
        institution: input.institution?.trim() || undefined,
        accountNumberMasked: input.accountNumberMasked?.trim() || undefined,
        isArchived: false,
        createdAt: new Date().toISOString(),
      };
      mutateDb((prev) => ({ ...prev, accounts: [...prev.accounts, acc] }));
      toast.success(`Account "${acc.name}" created`);
    },
    [mutateDb]
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<Omit<Account, 'id' | 'createdAt'>>) => {
      mutateDb((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
      toast.success('Account updated');
    },
    [mutateDb]
  );

  const toggleArchiveAccount = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === id ? { ...a, isArchived: !a.isArchived } : a
        ),
      }));
      toast.info('Account status updated');
    },
    [mutateDb]
  );

  const addCustomer = useCallback(
    (input: Omit<Customer, 'id' | 'isArchived' | 'createdAt'>): Customer => {
      const cust: Customer = {
        ...input,
        id: createId('cust'),
        isArchived: false,
        createdAt: new Date().toISOString(),
      };
      mutateDb((prev) => ({ ...prev, customers: [cust, ...prev.customers] }));
      toast.success(`Customer "${cust.company}" added`);
      return cust;
    },
    [mutateDb]
  );

  const updateCustomer = useCallback(
    (id: string, patch: Partial<Omit<Customer, 'id' | 'createdAt'>>) => {
      mutateDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      toast.success('Customer updated');
    },
    [mutateDb]
  );

  const toggleArchiveCustomer = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === id ? { ...c, isArchived: !c.isArchived } : c
        ),
      }));
      toast.info('Customer archive status updated');
    },
    [mutateDb]
  );

  const addInvoice = useCallback(
    (input: InvoiceInput): Invoice => {
      const inv: Invoice = {
        id: createId('inv'),
        invoiceNumber: input.invoiceNumber.trim(),
        customerId: input.customerId,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        currency: input.currency,
        lineItems: input.lineItems.map((item) => ({
          id: item.id || createId('li'),
          description: item.description.trim(),
          quantity: item.quantity,
          unitPriceMinor: toMinorUnits(item.unitPriceMajor),
        })),
        discountMinor: toMinorUnits(input.discountMajor),
        taxRatePercent: input.taxRatePercent,
        notes: input.notes?.trim() || undefined,
        isDraft: input.isDraft,
        isCancelled: false,
        payments: [],
        createdAt: new Date().toISOString(),
      };
      mutateDb((prev) => ({ ...prev, invoices: [inv, ...prev.invoices] }));
      toast.success(`Invoice ${inv.invoiceNumber} created`);
      return inv;
    },
    [mutateDb]
  );

  const updateInvoice = useCallback(
    (id: string, input: InvoiceInput) => {
      mutateDb((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === id
            ? {
                ...inv,
                invoiceNumber: input.invoiceNumber.trim(),
                customerId: input.customerId,
                issueDate: input.issueDate,
                dueDate: input.dueDate,
                currency: input.currency,
                lineItems: input.lineItems.map((item) => ({
                  id: item.id || createId('li'),
                  description: item.description.trim(),
                  quantity: item.quantity,
                  unitPriceMinor: toMinorUnits(item.unitPriceMajor),
                })),
                discountMinor: toMinorUnits(input.discountMajor),
                taxRatePercent: input.taxRatePercent,
                notes: input.notes?.trim() || undefined,
                isDraft: input.isDraft,
              }
            : inv
        ),
      }));
      toast.success('Invoice updated');
    },
    [mutateDb]
  );

  const cancelInvoice = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === id ? { ...inv, isCancelled: true, isDraft: false } : inv
        ),
      }));
      toast.info('Invoice cancelled');
    },
    [mutateDb]
  );

  const finalizeInvoice = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === id ? { ...inv, isDraft: false } : inv
        ),
      }));
      toast.success('Draft invoice issued');
    },
    [mutateDb]
  );

  const recordInvoicePayment = useCallback(
    (
      invoiceId: string,
      input: {
        date: string;
        amountMajor: number;
        accountId: string;
        reference: string;
        notes?: string;
      }
    ): boolean => {
      if (!db) return false;
      const invoice = db.invoices.find((i) => i.id === invoiceId);
      if (!invoice) {
        toast.error('Invoice not found');
        return false;
      }

      const amountMinor = toMinorUnits(input.amountMajor);
      const check = validateInvoicePayment(invoice, amountMinor, input.reference, referenceDate);
      if (!check.valid) {
        toast.error(check.reason);
        return false;
      }

      const customer = db.customers.find((c) => c.id === invoice.customerId);
      const paymentId = createId('pay');
      const txId = createId('tx');

      const reportingCurrency = db.settings.reportingCurrency;
      let fxFields: Partial<Transaction> = {};
      if (invoice.currency !== reportingCurrency) {
        const conv = convertAmountMinor(
          amountMinor,
          invoice.currency,
          reportingCurrency,
          db.exchangeRates,
          input.date
        );
        if (conv.ok) {
          fxFields = {
            appliedExchangeRate: conv.appliedRate,
            exchangeRateDate: input.date,
            convertedCurrency: reportingCurrency,
            convertedAmountMinor: conv.amountMinor,
          };
        }
      }

      const newPayment: InvoicePayment = {
        id: paymentId,
        invoiceId,
        date: input.date,
        amountMinor,
        accountId: input.accountId,
        transactionId: txId,
        reference: input.reference.trim(),
        notes: input.notes?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      const linkedTx: Transaction = {
        id: txId,
        type: 'income',
        date: input.date,
        description: `Payment for ${invoice.invoiceNumber} — ${customer?.company ?? 'Customer'}`,
        merchant: customer?.company,
        categoryId: 'cat-inc-consulting',
        accountId: input.accountId,
        currency: invoice.currency,
        amountMinor,
        ...fxFields,
        status: 'cleared',
        paymentReference: input.reference.trim(),
        notes: input.notes?.trim() || undefined,
        invoiceId,
        invoicePaymentId: paymentId,
        createdAt: new Date().toISOString(),
      };

      mutateDb((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === invoiceId
            ? { ...inv, payments: [...inv.payments, newPayment] }
            : inv
        ),
        transactions: [linkedTx, ...prev.transactions].sort((a, b) =>
          b.date.localeCompare(a.date)
        ),
      }));

      toast.success(`Payment recorded for ${invoice.invoiceNumber}`);
      return true;
    },
    [db, mutateDb, referenceDate]
  );

  const addSubscription = useCallback(
    (input: {
      name: string;
      provider: string;
      categoryId: string;
      amountMajor: number;
      currency: Subscription['currency'];
      frequency: Subscription['frequency'];
      nextBillingDate: string;
      accountId: string;
      status: Subscription['status'];
      notes?: string;
    }) => {
      const sub: Subscription = {
        id: createId('sub'),
        name: input.name.trim(),
        provider: input.provider.trim(),
        categoryId: input.categoryId,
        amountMinor: toMinorUnits(input.amountMajor),
        currency: input.currency,
        frequency: input.frequency,
        nextBillingDate: input.nextBillingDate,
        accountId: input.accountId,
        status: input.status,
        notes: input.notes?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      mutateDb((prev) => ({ ...prev, subscriptions: [sub, ...prev.subscriptions] }));
      toast.success(`Subscription "${sub.name}" saved`);
    },
    [mutateDb]
  );

  const updateSubscription = useCallback(
    (id: string, patch: Partial<Omit<Subscription, 'id' | 'createdAt'>>) => {
      mutateDb((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
      toast.success('Subscription updated');
    },
    [mutateDb]
  );

  const deleteSubscription = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.filter((s) => s.id !== id),
      }));
      toast.success('Subscription removed');
    },
    [mutateDb]
  );

  const recordSubscriptionPayment = useCallback(
    (subscriptionId: string, paymentDate = referenceDate) => {
      if (!db) return;
      const sub = db.subscriptions.find((s) => s.id === subscriptionId);
      if (!sub) return;
      addTransaction({
        type: 'expense',
        date: paymentDate,
        description: `${sub.name} (${sub.frequency} renewal)`,
        merchant: sub.provider,
        categoryId: sub.categoryId,
        accountId: sub.accountId,
        currency: sub.currency,
        amountMajor: sub.amountMinor / 100,
        status: 'cleared',
        paymentReference: `SUB-${sub.id.toUpperCase()}-${paymentDate.replace(/-/g, '')}`,
        subscriptionId: sub.id,
      });
    },
    [db, addTransaction, referenceDate]
  );

  const upsertBudget = useCallback(
    (input: {
      categoryId: string;
      month: string;
      allocatedMajor: number;
      currency: Budget['currency'];
      notes?: string;
    }) => {
      const allocatedMinor = toMinorUnits(input.allocatedMajor);
      mutateDb((prev) => {
        const existing = prev.budgets.find(
          (b) => b.categoryId === input.categoryId && b.month === input.month
        );
        if (existing) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === existing.id
                ? { ...b, allocatedMinor, currency: input.currency, notes: input.notes?.trim() }
                : b
            ),
          };
        }
        const created: Budget = {
          id: createId('bud'),
          categoryId: input.categoryId,
          month: input.month,
          allocatedMinor,
          currency: input.currency,
          notes: input.notes?.trim() || undefined,
        };
        return { ...prev, budgets: [...prev.budgets, created] };
      });
      toast.success('Monthly budget saved');
    },
    [mutateDb]
  );

  const deleteBudget = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== id),
      }));
      toast.success('Budget removed');
    },
    [mutateDb]
  );

  const addGoal = useCallback(
    (input: {
      name: string;
      category: FinancialGoal['category'];
      targetMajor: number;
      currentMajor: number;
      currency: FinancialGoal['currency'];
      targetDate: string;
      status: FinancialGoal['status'];
      notes?: string;
    }) => {
      const goal: FinancialGoal = {
        id: createId('goal'),
        name: input.name.trim(),
        category: input.category,
        targetAmountMinor: toMinorUnits(input.targetMajor),
        currentAmountMinor: toMinorUnits(input.currentMajor),
        currency: input.currency,
        targetDate: input.targetDate,
        status: input.status,
        notes: input.notes?.trim() || undefined,
        contributions: [],
        createdAt: new Date().toISOString(),
      };
      mutateDb((prev) => ({ ...prev, goals: [goal, ...prev.goals] }));
      toast.success(`Goal "${goal.name}" created`);
    },
    [mutateDb]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<Omit<FinancialGoal, 'id' | 'createdAt'>>) => {
      mutateDb((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
      }));
      toast.success('Goal updated');
    },
    [mutateDb]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
      toast.success('Goal deleted');
    },
    [mutateDb]
  );

  const addGoalContribution = useCallback(
    (goalId: string, amountMajor: number, date: string, note?: string) => {
      const amountMinor = toMinorUnits(amountMajor);
      if (amountMinor <= 0) {
        toast.error('Contribution amount must be positive');
        return;
      }
      mutateDb((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          const nextCurrent = addMinor(g.currentAmountMinor, amountMinor);
          const nextStatus =
            nextCurrent >= g.targetAmountMinor ? ('completed' as const) : g.status;
          return {
            ...g,
            currentAmountMinor: nextCurrent,
            status: nextStatus,
            contributions: [
              ...g.contributions,
              { id: createId('gc'), date, amountMinor, note: note?.trim() || undefined },
            ],
          };
        }),
      }));
      toast.success('Manual goal progress logged (ledger transactions unchanged)');
    },
    [mutateDb]
  );

  const addExchangeRate = useCallback(
    (input: Omit<ExchangeRate, 'id'>) => {
      const rate: ExchangeRate = { ...input, id: createId('fx') };
      mutateDb((prev) => ({
        ...prev,
        exchangeRates: [rate, ...prev.exchangeRates],
      }));
      toast.success(`Exchange rate ${input.fromCurrency} → ${input.toCurrency} saved`);
    },
    [mutateDb]
  );

  const deleteExchangeRate = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        exchangeRates: prev.exchangeRates.filter((r) => r.id !== id),
      }));
      toast.success('Exchange rate removed');
    },
    [mutateDb]
  );

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      mutateDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      toast.success('Settings saved');
    },
    [mutateDb]
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      mutateDb((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      toast.success('Profile updated');
    },
    [mutateDb]
  );

  const resetDemoData = useCallback(async () => {
    const fresh = await repository.resetDatabase();
    setDb(fresh);
    toast.success('Demonstration dataset restored to defaults');
  }, [repository]);

  const dismissAnomaly = useCallback(
    (id: string) => {
      mutateDb((prev) => {
        const existing = prev.dismissedAnomalyIds ?? [];
        if (existing.includes(id)) return prev;
        return { ...prev, dismissedAnomalyIds: [...existing, id] };
      });
      toast.info('Anomaly dismissed');
    },
    [mutateDb]
  );

  const restoreDismissedAnomalies = useCallback(() => {
    mutateDb((prev) => ({ ...prev, dismissedAnomalyIds: [] }));
    toast.success('Dismissed anomaly alerts restored');
  }, [mutateDb]);

  const markNotificationRead = useCallback(
    (id: string) => {
      mutateDb((prev) => {
        const existing = prev.readNotificationIds ?? [];
        if (existing.includes(id)) return prev;
        return { ...prev, readNotificationIds: [...existing, id] };
      });
    },
    [mutateDb]
  );

  const markAllNotificationsRead = useCallback(() => {
    mutateDb((prev) => {
      const existing = new Set(prev.readNotificationIds ?? []);
      // We store all current notification IDs passed or computed later via a custom action;
      // AppContext computes `notifications`, so we'll handle marking in a dedicated effect-safe helper below.
      return { ...prev, readNotificationIds: Array.from(existing) };
    });
  }, [mutateDb]);

  const addPlannedCashFlowItem = useCallback(
    (input: {
      type: PlannedCashFlowItem['type'];
      title: string;
      amountMajor: number;
      currency: PlannedCashFlowItem['currency'];
      expectedDate: string;
      notes?: string;
    }) => {
      const item: PlannedCashFlowItem = {
        id: createId('plan'),
        type: input.type,
        title: input.title.trim(),
        amountMinor: toMinorUnits(input.amountMajor),
        currency: input.currency,
        expectedDate: input.expectedDate,
        notes: input.notes?.trim() || undefined,
      };
      mutateDb((prev) => ({
        ...prev,
        plannedCashFlowItems: [...(prev.plannedCashFlowItems ?? []), item],
      }));
      toast.success('Planned cash flow item added');
    },
    [mutateDb]
  );

  const deletePlannedCashFlowItem = useCallback(
    (id: string) => {
      mutateDb((prev) => ({
        ...prev,
        plannedCashFlowItems: (prev.plannedCashFlowItems ?? []).filter((p) => p.id !== id),
      }));
      toast.info('Planned item removed');
    },
    [mutateDb]
  );

  const dateBounds = useMemo(
    () => resolveDateBounds(datePreset, referenceDate, customStartDate, customEndDate),
    [datePreset, referenceDate, customStartDate, customEndDate]
  );

  const accountBalances = useMemo(() => {
    if (!db) {
      return { items: [], totalReportingBalanceMinor: 0, missingRatePairs: [] };
    }
    return computeAccountBalances(
      db.accounts,
      db.transactions,
      db.settings.reportingCurrency,
      db.exchangeRates
    );
  }, [db]);

  const periodMetrics = useMemo<PeriodMetrics>(() => {
    if (!db) {
      return {
        revenueMinor: 0,
        expensesMinor: 0,
        netIncomeMinor: 0,
        profitMarginPercent: null,
        prevRevenueMinor: 0,
        prevExpensesMinor: 0,
        prevNetIncomeMinor: 0,
        revenueChangePercent: null,
        expensesChangePercent: null,
        netIncomeChangePercent: null,
        unconvertedTransactionCount: 0,
        missingRatePairs: [],
      };
    }
    return computePeriodMetrics(
      db.transactions,
      db.settings.reportingCurrency,
      db.exchangeRates,
      dateBounds
    );
  }, [db, dateBounds]);

  const monthlyCashFlow = useMemo(() => {
    if (!db) return [];
    return computeMonthlyCashFlow(
      db.accounts,
      db.transactions,
      db.settings.reportingCurrency,
      db.exchangeRates,
      12,
      referenceDate
    );
  }, [db, referenceDate]);

  const currentMonthBudgets = useMemo(() => {
    if (!db) return [];
    return computeBudgetStatuses(
      db.budgets,
      db.transactions,
      db.categories,
      referenceDate.slice(0, 7),
      db.settings.reportingCurrency,
      db.exchangeRates
    );
  }, [db, referenceDate]);

  const observations = useMemo(() => {
    if (!db) return [];
    return computeRuleBasedObservations({
      metrics: periodMetrics,
      invoices: db.invoices,
      budgets: currentMonthBudgets,
      subscriptions: db.subscriptions,
      reportingCurrency: db.settings.reportingCurrency,
      rates: db.exchangeRates,
      today: referenceDate,
    });
  }, [db, periodMetrics, currentMonthBudgets, referenceDate]);

  const baseForecast90d = useMemo(() => {
    if (!db) return null;
    return computeCashFlowForecast({
      accounts: db.accounts,
      transactions: db.transactions,
      invoices: db.invoices,
      subscriptions: db.subscriptions,
      plannedItems: db.plannedCashFlowItems ?? [],
      reportingCurrency: db.settings.reportingCurrency,
      rates: db.exchangeRates,
      horizonDays: 90,
      conservativeDelayDays: 21,
      asOfDate: referenceDate,
    });
  }, [db, referenceDate]);

  const anomalies = useMemo(() => {
    if (!db) return [];
    return detectFinancialAnomalies({
      transactions: db.transactions,
      categories: db.categories,
      invoices: db.invoices,
      budgets: currentMonthBudgets,
      subscriptions: db.subscriptions,
      totalCashBalanceMinor: accountBalances.totalReportingBalanceMinor,
      projectedShortfallDate: baseForecast90d?.scenarios.base.shortfallDate ?? null,
      reportingCurrency: db.settings.reportingCurrency,
      rates: db.exchangeRates,
      dismissedIds: db.dismissedAnomalyIds ?? [],
      referenceDate,
    });
  }, [db, currentMonthBudgets, accountBalances.totalReportingBalanceMinor, baseForecast90d, referenceDate]);

  const notifications = useMemo(() => {
    if (!db) return [];
    return buildNotifications({
      invoices: db.invoices,
      subscriptions: db.subscriptions,
      budgets: currentMonthBudgets,
      goals: db.goals,
      anomalies,
      shortfallDate: baseForecast90d?.scenarios.base.shortfallDate ?? null,
      preferences: db.settings.notifications,
      readIds: db.readNotificationIds ?? [],
      reportingCurrency: db.settings.reportingCurrency,
      rates: db.exchangeRates,
      referenceDate,
    });
  }, [db, currentMonthBudgets, anomalies, baseForecast90d, referenceDate]);

  const handleMarkAllNotificationsRead = useCallback(() => {
    const allIds = notifications.map((n) => n.id);
    mutateDb((prev) => ({
      ...prev,
      readNotificationIds: Array.from(new Set([...(prev.readNotificationIds ?? []), ...allIds])),
    }));
  }, [notifications, mutateDb]);

  // Keep unused import check happy if computeInvoiceSummary isn't directly called here
  void computeInvoiceSummary;
  void markAllNotificationsRead;

  const value: AppContextValue = {
    isLoading,
    persistenceMode: authMode === 'cloud' ? 'supabase' : 'local-demo',
    authMode,
    isCloudConfigured: isSupabaseConfigured,
    isAuthenticated,
    db,
    theme,
    datePreset,
    customStartDate,
    customEndDate,
    dateBounds,
    referenceDate,
    accountBalances,
    periodMetrics,
    monthlyCashFlow,
    currentMonthBudgets,
    observations,
    anomalies,
    notifications,
    baseForecast90d,
    signInDemo,
    signInCloud,
    signUpCloud,
    sendPasswordReset,
    signOut,
    setTheme,
    toggleTheme,
    setDateRange,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addAccount,
    updateAccount,
    toggleArchiveAccount,
    addCustomer,
    updateCustomer,
    toggleArchiveCustomer,
    addInvoice,
    updateInvoice,
    cancelInvoice,
    finalizeInvoice,
    recordInvoicePayment,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    recordSubscriptionPayment,
    upsertBudget,
    deleteBudget,
    addGoal,
    updateGoal,
    deleteGoal,
    addGoalContribution,
    addExchangeRate,
    deleteExchangeRate,
    updateSettings,
    updateProfile,
    resetDemoData,
    dismissAnomaly,
    restoreDismissedAnomalies,
    markNotificationRead,
    markAllNotificationsRead: handleMarkAllNotificationsRead,
    addPlannedCashFlowItem,
    deletePlannedCashFlowItem,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
