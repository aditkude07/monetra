import type { CurrencyCode } from '@/types/finance';

/**
 * Phase 2 Gemini API integration contract.
 * In Phase 1, Monetra prepares this structured, non-sensitive summary snapshot
 * and displays deterministic rule-based financial observations.
 */
export interface FinancialContextSnapshot {
  generatedAt: string;
  businessName: string;
  reportingCurrency: CurrencyCode;
  periodLabel: string;
  revenueMinor: number;
  expensesMinor: number;
  netIncomeMinor: number;
  profitMarginPercent: number | null;
  totalCashMinor: number;
  overdueInvoiceCount: number;
  overdueInvoiceTotalMinor: number;
  exceededBudgetCategories: string[];
  upcomingSubscriptionsCount: number;
}

export interface AIInsightItem {
  id: string;
  title: string;
  summary: string;
  impact: 'high' | 'medium' | 'low';
  category: 'cash_flow' | 'receivables' | 'expense_control' | 'margin';
}

export interface AIFinancialAdvisorService {
  readonly isAvailable: boolean;
  generateInsights(snapshot: FinancialContextSnapshot): Promise<AIInsightItem[]>;
}
