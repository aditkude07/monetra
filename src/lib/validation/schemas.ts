import { z } from 'zod';

const currencyEnum = z.enum(['INR', 'USD', 'EUR', 'GBP']);
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format');

const MAX_MONETARY_MAJOR = 1_000_000_000;

export const transactionSchema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    date: dateString,
    description: z.string().trim().min(2, 'Description is required').max(160),
    merchant: z.string().trim().max(100).optional(),
    categoryId: z.string().max(80).optional(),
    accountId: z.string().min(1, 'Account is required').max(80),
    toAccountId: z.string().max(80).optional(),
    currency: currencyEnum,
    amount: z.coerce
      .number()
      .positive('Amount must be greater than zero')
      .max(MAX_MONETARY_MAJOR, 'Amount exceeds maximum allowed limit'),
    appliedExchangeRate: z.coerce.number().positive().max(100_000).optional(),
    status: z.enum(['cleared', 'pending']),
    paymentReference: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type !== 'transfer' && !data.categoryId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Category is required for income and expense transactions',
        path: ['categoryId'],
      });
    }
    if (data.type === 'transfer') {
      if (!data.toAccountId) {
        ctx.addIssue({
          code: 'custom',
          message: 'Destination account is required for transfers',
          path: ['toAccountId'],
        });
      } else if (data.toAccountId === data.accountId) {
        ctx.addIssue({
          code: 'custom',
          message: 'Source and destination accounts must be different',
          path: ['toAccountId'],
        });
      }
    }
  });

export const accountSchema = z.object({
  name: z.string().trim().min(2, 'Account name is required').max(80),
  type: z.enum(['bank', 'savings', 'cash', 'wallet', 'other']),
  currency: currencyEnum,
  openingBalance: z.coerce
    .number()
    .min(0, 'Opening balance cannot be negative')
    .max(MAX_MONETARY_MAJOR, 'Opening balance exceeds maximum allowed limit'),
  institution: z.string().trim().max(80).optional(),
  accountNumberMasked: z.string().trim().max(24).optional(),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'Contact name is required').max(100),
  company: z.string().trim().min(2, 'Company name is required').max(120),
  email: z.string().trim().email('Valid email address is required').max(160),
  phone: z.string().trim().max(30).optional(),
  billingAddress: z.string().trim().max(240).optional(),
  gstOrTaxId: z.string().trim().max(40).optional(),
  currency: currencyEnum,
  notes: z.string().trim().max(400).optional(),
});

export const invoiceLineItemSchema = z.object({
  id: z.string().max(80),
  description: z.string().trim().min(2, 'Item description required').max(160),
  quantity: z.coerce.number().positive('Quantity must be > 0').max(10_000),
  unitPrice: z.coerce
    .number()
    .min(0, 'Unit price cannot be negative')
    .max(MAX_MONETARY_MAJOR, 'Unit price exceeds maximum allowed limit'),
});

export const invoiceSchema = z
  .object({
    invoiceNumber: z.string().trim().min(3, 'Invoice number required').max(40),
    customerId: z.string().min(1, 'Customer is required').max(80),
    issueDate: dateString,
    dueDate: dateString,
    currency: currencyEnum,
    discount: z.coerce
      .number()
      .min(0, 'Discount cannot be negative')
      .max(MAX_MONETARY_MAJOR, 'Discount exceeds maximum allowed limit'),
    taxRatePercent: z.coerce.number().min(0).max(100),
    notes: z.string().trim().max(500).optional(),
    isDraft: z.boolean().default(false),
    lineItems: z
      .array(invoiceLineItemSchema)
      .min(1, 'Add at least one line item')
      .max(100, 'Maximum 100 line items per invoice'),
  })
  .refine((d) => d.dueDate >= d.issueDate, {
    message: 'Due date cannot be earlier than issue date',
    path: ['dueDate'],
  });

export const invoicePaymentSchema = z.object({
  date: dateString,
  amount: z.coerce
    .number()
    .positive('Payment must be greater than zero')
    .max(MAX_MONETARY_MAJOR, 'Payment exceeds maximum allowed limit'),
  accountId: z.string().min(1, 'Destination account is required').max(80),
  reference: z.string().trim().min(2, 'Payment reference is required').max(80),
  notes: z.string().trim().max(300).optional(),
});

export const subscriptionSchema = z.object({
  name: z.string().trim().min(2, 'Subscription name required').max(80),
  provider: z.string().trim().min(2, 'Provider is required').max(80),
  categoryId: z.string().min(1, 'Category is required').max(80),
  amount: z.coerce
    .number()
    .positive('Amount must be greater than zero')
    .max(MAX_MONETARY_MAJOR, 'Amount exceeds maximum allowed limit'),
  currency: currencyEnum,
  frequency: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']),
  nextBillingDate: dateString,
  accountId: z.string().min(1, 'Payment account is required').max(80),
  status: z.enum(['active', 'cancelled']),
  notes: z.string().trim().max(300).optional(),
});

export const budgetSchema = z.object({
  categoryId: z.string().min(1, 'Expense category is required').max(80),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM month format'),
  allocated: z.coerce
    .number()
    .min(0, 'Budget allocation cannot be negative')
    .max(MAX_MONETARY_MAJOR, 'Budget exceeds maximum allowed limit'),
  currency: currencyEnum,
  notes: z.string().trim().max(240).optional(),
});

export const goalSchema = z.object({
  name: z.string().trim().min(2, 'Goal name is required').max(100),
  category: z.enum([
    'emergency_reserve',
    'equipment',
    'expansion',
    'revenue_target',
    'savings_target',
  ]),
  targetAmount: z.coerce
    .number()
    .positive('Target must be greater than zero')
    .max(MAX_MONETARY_MAJOR, 'Target exceeds maximum allowed limit'),
  currentAmount: z.coerce
    .number()
    .min(0, 'Current amount cannot be negative')
    .max(MAX_MONETARY_MAJOR, 'Current amount exceeds maximum allowed limit'),
  currency: currencyEnum,
  targetDate: dateString,
  status: z.enum(['active', 'completed', 'paused']),
  notes: z.string().trim().max(300).optional(),
});

export const exchangeRateSchema = z
  .object({
    fromCurrency: currencyEnum,
    toCurrency: currencyEnum,
    rate: z.coerce.number().positive('Exchange rate must be positive').max(100_000),
    effectiveDate: dateString,
  })
  .refine((d) => d.fromCurrency !== d.toCurrency, {
    message: 'Currencies must differ',
    path: ['toCurrency'],
  });
