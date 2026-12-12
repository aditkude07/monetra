export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type ThemeMode = 'dark' | 'light';

export type DateFormatPreference = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export type DateRangePreset = 'this_month' | 'last_3_months' | 'last_6_months' | 'this_year' | 'all_time' | 'custom';

export type AccountType = 'bank' | 'savings' | 'cash' | 'wallet' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  openingBalanceMinor: number;
  institution?: string;
  accountNumberMasked?: string;
  isArchived: boolean;
  createdAt: string;
}

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
}

export type TransactionType = 'income' | 'expense' | 'transfer';

export type TransactionStatus = 'cleared' | 'pending';

export interface Transaction {
  id: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  description: string;
  merchant?: string;
  categoryId?: string; // Required for income/expense; omitted for transfer
  accountId: string;
  toAccountId?: string; // Required for transfer
  currency: CurrencyCode;
  /** Positive integer minor units (e.g., paise or cents) */
  amountMinor: number;
  /**
   * Optional locked conversion rate to the reporting currency at transaction time.
   * Preserves historical accuracy even if current exchange rates or display currency change.
   */
  appliedExchangeRate?: number;
  exchangeRateDate?: string;
  convertedCurrency?: CurrencyCode;
  convertedAmountMinor?: number;
  status: TransactionStatus;
  paymentReference?: string;
  notes?: string;
  invoiceId?: string;
  invoicePaymentId?: string;
  subscriptionId?: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  company: string;
  email: string;
  phone?: string;
  billingAddress?: string;
  gstOrTaxId?: string;
  currency: CurrencyCode;
  isArchived: boolean;
  notes?: string;
  createdAt: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceMinor: number;
}

export interface InvoicePayment {
  id: string;
  invoiceId: string;
  date: string; // YYYY-MM-DD
  amountMinor: number;
  accountId: string;
  transactionId: string;
  reference: string;
  notes?: string;
  createdAt: string;
}

export type InvoiceStatus =
  | 'draft'
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: CurrencyCode;
  lineItems: InvoiceLineItem[];
  discountMinor: number;
  taxRatePercent: number; // e.g., 18 for 18% GST
  notes?: string;
  isDraft: boolean;
  isCancelled: boolean;
  payments: InvoicePayment[];
  createdAt: string;
}

export type BillingFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Subscription {
  id: string;
  name: string;
  provider: string;
  categoryId: string;
  amountMinor: number;
  currency: CurrencyCode;
  frequency: BillingFrequency;
  nextBillingDate: string; // YYYY-MM-DD
  accountId: string;
  status: 'active' | 'cancelled';
  notes?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  month: string; // YYYY-MM
  allocatedMinor: number;
  currency: CurrencyCode;
  notes?: string;
}

export type GoalCategory =
  | 'emergency_reserve'
  | 'equipment'
  | 'expansion'
  | 'revenue_target'
  | 'savings_target';

export type GoalStatus = 'active' | 'completed' | 'paused';

export interface GoalContribution {
  id: string;
  date: string;
  amountMinor: number;
  note?: string;
}

export interface FinancialGoal {
  id: string;
  name: string;
  category: GoalCategory;
  targetAmountMinor: number;
  currentAmountMinor: number;
  currency: CurrencyCode;
  targetDate: string;
  status: GoalStatus;
  notes?: string;
  contributions: GoalContribution[];
  createdAt: string;
}

export interface ExchangeRate {
  id: string;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  rate: number; // e.g., 84.50 for USD -> INR
  effectiveDate: string; // YYYY-MM-DD
}

export interface NotificationPreferences {
  overdueInvoices: boolean;
  budgetWarnings: boolean;
  upcomingRenewals: boolean;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export interface UserSettings {
  businessName: string;
  businessType: string;
  businessEmail: string;
  businessAddress: string;
  taxId?: string;
  reportingCurrency: CurrencyCode;
  theme: ThemeMode;
  dateFormat: DateFormatPreference;
  notifications: NotificationPreferences;
}

export interface PlannedCashFlowItem {
  id: string;
  type: 'inflow' | 'outflow';
  title: string;
  amountMinor: number;
  currency: CurrencyCode;
  expectedDate: string; // YYYY-MM-DD
  notes?: string;
}

export interface AppDatabase {
  version: number;
  workspaceId: string;
  profile: UserProfile;
  settings: UserSettings;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  customers: Customer[];
  invoices: Invoice[];
  subscriptions: Subscription[];
  budgets: Budget[];
  goals: FinancialGoal[];
  exchangeRates: ExchangeRate[];
  dismissedAnomalyIds?: string[];
  readNotificationIds?: string[];
  plannedCashFlowItems?: PlannedCashFlowItem[];
}
