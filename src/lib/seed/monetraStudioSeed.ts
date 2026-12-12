import type {
  Account,
  AppDatabase,
  Budget,
  Category,
  CurrencyCode,
  Customer,
  ExchangeRate,
  FinancialGoal,
  Invoice,
  Subscription,
  Transaction,
} from '@/types/finance';

export const DEMO_REFERENCE_DATE = '2026-12-12';

const CATEGORIES: Category[] = [
  { id: 'cat-inc-retainer', name: 'Retainer Fees', kind: 'income', color: '#10B981', icon: 'Repeat' },
  { id: 'cat-inc-consulting', name: 'Product & Tech Consulting', kind: 'income', color: '#34D399', icon: 'Briefcase' },
  { id: 'cat-inc-design', name: 'UI/UX Design Sprints', kind: 'income', color: '#059669', icon: 'Palette' },
  { id: 'cat-inc-support', name: 'Maintenance & SLA', kind: 'income', color: '#38BDF8', icon: 'ShieldCheck' },

  { id: 'cat-exp-payroll', name: 'Payroll & Contractors', kind: 'expense', color: '#6366F1', icon: 'Users' },
  { id: 'cat-exp-cloud', name: 'Cloud & Infrastructure', kind: 'expense', color: '#38BDF8', icon: 'Cloud' },
  { id: 'cat-exp-software', name: 'Software Subscriptions', kind: 'expense', color: '#8B5CF6', icon: 'Layers' },
  { id: 'cat-exp-office', name: 'Office & Coworking', kind: 'expense', color: '#F59E0B', icon: 'Building2' },
  { id: 'cat-exp-marketing', name: 'Marketing & Growth', kind: 'expense', color: '#EC4899', icon: 'Megaphone' },
  { id: 'cat-exp-travel', name: 'Client Travel & Events', kind: 'expense', color: '#14B8A6', icon: 'Plane' },
  { id: 'cat-exp-legal', name: 'Accounting & Legal', kind: 'expense', color: '#F97316', icon: 'Scale' },
  { id: 'cat-exp-ops', name: 'Equipment & Operations', kind: 'expense', color: '#64748B', icon: 'Monitor' },
];

const ACCOUNTS: Account[] = [
  {
    id: 'acc-hdfc',
    name: 'HDFC Business Current',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 64_500_000, // ₹6,45,000.00
    institution: 'HDFC Bank',
    accountNumberMasked: '•••• 4821',
    isArchived: false,
    createdAt: '2026-01-01T09:00:00Z',
  },
  {
    id: 'acc-icici',
    name: 'ICICI Reserve Savings',
    type: 'savings',
    currency: 'INR',
    openingBalanceMinor: 42_000_000, // ₹4,20,000.00
    institution: 'ICICI Bank',
    accountNumberMasked: '•••• 9104',
    isArchived: false,
    createdAt: '2026-01-01T09:00:00Z',
  },
  {
    id: 'acc-wise',
    name: 'Wise Multi-Currency USD',
    type: 'wallet',
    currency: 'USD',
    openingBalanceMinor: 420_000, // $4,200.00
    institution: 'Wise Business',
    accountNumberMasked: '•••• 7730',
    isArchived: false,
    createdAt: '2026-01-01T09:00:00Z',
  },
  {
    id: 'acc-cash',
    name: 'Studio Petty Cash',
    type: 'cash',
    currency: 'INR',
    openingBalanceMinor: 15_000_000, // ₹1,50,000.00
    institution: 'Cash Drawer',
    accountNumberMasked: 'CASH-01',
    isArchived: false,
    createdAt: '2026-01-01T09:00:00Z',
  },
];

const EXCHANGE_RATES: ExchangeRate[] = [
  { id: 'fx-usd-inr', fromCurrency: 'USD', toCurrency: 'INR', rate: 84.5, effectiveDate: '2026-12-01' },
  { id: 'fx-eur-inr', fromCurrency: 'EUR', toCurrency: 'INR', rate: 90.2, effectiveDate: '2026-12-01' },
  { id: 'fx-gbp-inr', fromCurrency: 'GBP', toCurrency: 'INR', rate: 107.4, effectiveDate: '2026-12-01' },
];

const CUSTOMERS: Customer[] = [
  { id: 'cust-1', name: 'Aarav Mehta', company: 'FinBridge Technologies', email: 'aarav@finbridge.in', phone: '+91 98201 44120', billingAddress: 'BKC, Mumbai 400051', gstOrTaxId: '27AABCF1234D1Z5', currency: 'INR', isArchived: false, createdAt: '2026-01-04T10:00:00Z' },
  { id: 'cust-2', name: 'Priya Nair', company: 'Kovai Logistics Systems', email: 'priya@kovailogistics.com', phone: '+91 98400 71829', billingAddress: 'Indiranagar, Bengaluru 560038', gstOrTaxId: '29AAACK8821M1Z2', currency: 'INR', isArchived: false, createdAt: '2026-01-06T10:00:00Z' },
  { id: 'cust-3', name: 'Daniel Brooks', company: 'Northstar Cloud Inc.', email: 'dbrooks@northstarcloud.io', phone: '+1 415 890 2231', billingAddress: '548 Market St, San Francisco, CA', currency: 'USD', isArchived: false, createdAt: '2026-01-10T10:00:00Z' },
  { id: 'cust-4', name: 'Rohan Kulkarni', company: 'Verve Health Care', email: 'rohan@vervehealth.in', phone: '+91 97650 33190', billingAddress: 'Baner, Pune 411045', gstOrTaxId: '27AAACV5420K1Z8', currency: 'INR', isArchived: false, createdAt: '2026-01-14T10:00:00Z' },
  { id: 'cust-5', name: 'Elena Rostova', company: 'Nordic Pay GmbH', email: 'elena@nordicpay.eu', phone: '+49 30 901820', billingAddress: 'Friedrichstr. 112, Berlin', currency: 'EUR', isArchived: false, createdAt: '2026-02-02T10:00:00Z' },
  { id: 'cust-6', name: 'Siddharth Rao', company: 'ZestCart Commerce', email: 'sid@zestcart.in', phone: '+91 99102 66410', billingAddress: 'Cyber Hub, Gurugram 122002', gstOrTaxId: '06AAACZ2901P1Z3', currency: 'INR', isArchived: false, createdAt: '2026-02-11T10:00:00Z' },
  { id: 'cust-7', name: 'Hannah Abbott', company: 'Thames Ledger Ltd', email: 'hannah@thamesledger.co.uk', phone: '+44 20 7946 0821', billingAddress: '22 Bishopsgate, London', currency: 'GBP', isArchived: false, createdAt: '2026-02-19T10:00:00Z' },
  { id: 'cust-8', name: 'Vikramaditya Sen', company: 'Surya Renewables', email: 'vikram@suryarenew.in', phone: '+91 98301 55219', billingAddress: 'Salt Lake Sector V, Kolkata', gstOrTaxId: '19AAACS4412Q1Z9', currency: 'INR', isArchived: false, createdAt: '2026-03-03T10:00:00Z' },
  { id: 'cust-9', name: 'Neha Sharma', company: 'PulseEd Learning', email: 'neha@pulseed.in', phone: '+91 98114 90233', billingAddress: 'HSR Layout, Bengaluru 560102', gstOrTaxId: '29AAACP7710N1Z1', currency: 'INR', isArchived: false, createdAt: '2026-03-18T10:00:00Z' },
  { id: 'cust-10', name: 'Marcus Chen', company: 'Apex Quant Labs', email: 'mchen@apexquant.ai', phone: '+1 646 512 9044', billingAddress: '350 Hudson St, New York, NY', currency: 'USD', isArchived: false, createdAt: '2026-04-05T10:00:00Z' },
  { id: 'cust-11', name: 'Ananya Iyer', company: 'Craftly Retail', email: 'ananya@craftly.in', phone: '+91 98451 11904', billingAddress: 'T. Nagar, Chennai 600017', gstOrTaxId: '33AAACC1982L1Z7', currency: 'INR', isArchived: false, createdAt: '2026-04-22T10:00:00Z' },
  { id: 'cust-12', name: 'Kabir Malhotra', company: 'MetroFleet Mobility', email: 'kabir@metrofleet.in', phone: '+91 98209 84120', billingAddress: 'Lower Parel, Mumbai 400013', gstOrTaxId: '27AAACM6512B1Z4', currency: 'INR', isArchived: false, createdAt: '2026-05-09T10:00:00Z' },
  { id: 'cust-13', name: 'Claire Dupont', company: 'Atelier Lumiere SAS', email: 'claire@atelierlumiere.fr', phone: '+33 1 42 68 55 00', billingAddress: 'Rue de Rivoli, Paris', currency: 'EUR', isArchived: false, createdAt: '2026-06-14T10:00:00Z' },
  { id: 'cust-14', name: 'Devika Joshi', company: 'Aether BioAnalytics', email: 'devika@aetherbio.in', phone: '+91 98920 77312', billingAddress: 'HITEC City, Hyderabad 500081', gstOrTaxId: '36AAACA9012R1Z6', currency: 'INR', isArchived: false, createdAt: '2026-07-08T10:00:00Z' },
  { id: 'cust-15', name: 'Oliver Grant', company: 'Harborline Ventures', email: 'oliver@harborline.vc', phone: '+1 312 880 1122', billingAddress: '233 S Wacker Dr, Chicago, IL', currency: 'USD', isArchived: false, createdAt: '2026-08-19T10:00:00Z' },
  { id: 'cust-16', name: 'Tara Deshmukh', company: 'Legacy Print Media', email: 'tara@legacyprint.in', phone: '+91 98220 31044', billingAddress: 'Shivajinagar, Pune 411005', currency: 'INR', isArchived: true, notes: 'Archived after Q2 project completion.', createdAt: '2026-01-20T10:00:00Z' },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildInvoicesAndTransactions(): {
  invoices: Invoice[];
  transactions: Transaction[];
} {
  const transactions: Transaction[] = [];
  const invoices: Invoice[] = [];
  let txCounter = 1;

  const nextTxId = () => `tx-${String(txCounter++).padStart(4, '0')}`;

  // Helper to lock historical INR value for foreign currencies
  const fxLock = (currency: CurrencyCode, amountMinor: number, date: string) => {
    if (currency === 'INR') return {};
    const rate = currency === 'USD' ? 84.5 : currency === 'EUR' ? 90.2 : 107.4;
    return {
      appliedExchangeRate: rate,
      exchangeRateDate: date,
      convertedCurrency: 'INR' as const,
      convertedAmountMinor: Math.round(amountMinor * rate),
    };
  };

  // Monthly baseline operational expenses + retainers across 12 months (Jan..Dec 2026)
  // Designed to show seasonal Q1-Q4 consulting revenue growth, Q3 dip/cost increase, and strong Q4 finish.
  const monthlyExpenseProfiles = [
    { month: '2026-01', payroll: 19_500_000, cloud: 2_800_000, software: 1_950_000, office: 3_200_000, mktg: 1_400_000, travel: 900_000, legal: 1_200_000, ops: 1_100_000 },
    { month: '2026-02', payroll: 19_500_000, cloud: 2_950_000, software: 2_050_000, office: 3_200_000, mktg: 1_600_000, travel: 1_250_000, legal: 800_000, ops: 950_000 },
    { month: '2026-03', payroll: 21_000_000, cloud: 3_100_000, software: 2_100_000, office: 3_200_000, mktg: 2_100_000, travel: 1_800_000, legal: 2_200_000, ops: 1_650_000 },
    { month: '2026-04', payroll: 21_500_000, cloud: 3_300_000, software: 2_250_000, office: 3_400_000, mktg: 1_900_000, travel: 1_100_000, legal: 900_000, ops: 2_800_000 },
    { month: '2026-05', payroll: 22_000_000, cloud: 3_450_000, software: 2_300_000, office: 3_400_000, mktg: 2_200_000, travel: 1_450_000, legal: 900_000, ops: 1_200_000 },
    { month: '2026-06', payroll: 23_500_000, cloud: 3_600_000, software: 2_400_000, office: 3_400_000, mktg: 2_800_000, travel: 2_600_000, legal: 1_500_000, ops: 1_800_000 },
    { month: '2026-07', payroll: 24_000_000, cloud: 3_850_000, software: 2_550_000, office: 3_600_000, mktg: 3_100_000, travel: 2_900_000, legal: 1_100_000, ops: 3_400_000 }, // high spend / negative cashflow month
    { month: '2026-08', payroll: 24_000_000, cloud: 3_700_000, software: 2_500_000, office: 3_600_000, mktg: 2_400_000, travel: 1_300_000, legal: 1_000_000, ops: 1_400_000 },
    { month: '2026-09', payroll: 25_000_000, cloud: 3_900_000, software: 2_600_000, office: 3_600_000, mktg: 2_500_000, travel: 1_900_000, legal: 1_800_000, ops: 1_500_000 },
    { month: '2026-10', payroll: 26_000_000, cloud: 4_100_000, software: 2_750_000, office: 3_800_000, mktg: 3_000_000, travel: 2_100_000, legal: 1_200_000, ops: 2_100_000 },
    { month: '2026-11', payroll: 26_500_000, cloud: 4_350_000, software: 2_850_000, office: 3_800_000, mktg: 3_200_000, travel: 1_750_000, legal: 1_100_000, ops: 1_600_000 },
    { month: '2026-12', payroll: 27_000_000, cloud: 4_850_000, software: 2_950_000, office: 3_800_000, mktg: 4_400_000, travel: 1_400_000, legal: 1_100_000, ops: 1_350_000 }, // marketing exceeds Dec budget, cloud hits warning
  ];

  const monthlyDirectRetainers = [
    14_000_000, 15_500_000, 18_000_000, 17_200_000, 19_500_000, 22_000_000,
    13_500_000, 18_500_000, 21_500_000, 24_500_000, 26_000_000, 22_500_000,
  ];

  monthlyExpenseProfiles.forEach((p, idx) => {
    const m = p.month;
    const isCurrentMonth = m === '2026-12';
    const maxDay = isCurrentMonth ? 11 : 26;

    // 1. Direct Retainer & SLA income (2-3 transactions per month)
    const retainerTotal = monthlyDirectRetainers[idx];
    const partA = Math.round(retainerTotal * 0.6);
    const partB = retainerTotal - partA;

    transactions.push({
      id: nextTxId(),
      type: 'income',
      date: `${m}-03`,
      description: 'Monthly Engineering Retainer — FinBridge',
      merchant: 'FinBridge Technologies',
      categoryId: 'cat-inc-retainer',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: partA,
      status: 'cleared',
      paymentReference: `NEFT-FB-${m.replace('-', '')}`,
      createdAt: `${m}-03T11:00:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'income',
      date: `${m}-08`,
      description: 'Dedicated Design & SLA Retainer — Kovai Systems',
      merchant: 'Kovai Logistics Systems',
      categoryId: 'cat-inc-support',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: partB,
      status: 'cleared',
      paymentReference: `IMPS-KV-${m.replace('-', '')}`,
      createdAt: `${m}-08T14:20:00Z`,
    });

    // USD Consulting payout to Wise every odd month + Dec
    if (idx % 2 === 0 || isCurrentMonth) {
      const usdAmount = idx === 11 ? 185_000 : 140_000 + idx * 8_000; // $1,400 - $2,200
      const dateStr = `${m}-${pad2(Math.min(10, maxDay))}`;
      transactions.push({
        id: nextTxId(),
        type: 'income',
        date: dateStr,
        description: 'Northstar Cloud Advisory Milestone',
        merchant: 'Northstar Cloud Inc.',
        categoryId: 'cat-inc-consulting',
        accountId: 'acc-wise',
        currency: 'USD',
        amountMinor: usdAmount,
        ...fxLock('USD', usdAmount, dateStr),
        status: 'cleared',
        paymentReference: `ACH-NS-${m}`,
        createdAt: `${dateStr}T16:00:00Z`,
      });
    }

    // 2. Monthly Expenses (10-12 transactions per month)
    // Split payroll into Core Engineering + Design Contractor
    const corePayroll = Math.round(p.payroll * 0.68);
    const contractorPayroll = p.payroll - corePayroll;

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-01`,
      description: 'Core Studio Payroll Disbursement',
      merchant: 'RazorpayX Payroll',
      categoryId: 'cat-exp-payroll',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: corePayroll,
      status: 'cleared',
      paymentReference: `PAY-${m}-01`,
      createdAt: `${m}-01T10:00:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-05`,
      description: 'Senior UI & QA Contractor Payouts',
      merchant: 'Independent Contractors',
      categoryId: 'cat-exp-payroll',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: contractorPayroll,
      status: 'cleared',
      paymentReference: `CTR-${m}-05`,
      createdAt: `${m}-05T15:00:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-04`,
      description: 'Coworking Studio Lease & Utilities',
      merchant: 'WeWork BKC Mumbai',
      categoryId: 'cat-exp-office',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.office,
      status: 'cleared',
      paymentReference: `WW-${m}`,
      createdAt: `${m}-04T12:00:00Z`,
    });

    // Cloud in USD via Wise
    const awsUsd = Math.round((p.cloud * 0.65) / 84.5);
    const awsDate = `${m}-06`;
    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: awsDate,
      description: 'AWS Production & Staging Workloads',
      merchant: 'Amazon Web Services',
      categoryId: 'cat-exp-cloud',
      accountId: 'acc-wise',
      currency: 'USD',
      amountMinor: awsUsd,
      ...fxLock('USD', awsUsd, awsDate),
      status: 'cleared',
      paymentReference: `AWS-${m}`,
      createdAt: `${awsDate}T09:30:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-07`,
      description: 'Vercel Pro, Supabase & Cloudflare Edge',
      merchant: 'Cloudflare / Vercel',
      categoryId: 'cat-exp-cloud',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.cloud - Math.round(awsUsd * 84.5),
      status: 'cleared',
      paymentReference: `CLD-${m}`,
      createdAt: `${m}-07T11:15:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-09`,
      description: 'Figma, Linear, Notion & GitHub Seats',
      merchant: 'SaaS Tooling Bundle',
      categoryId: 'cat-exp-software',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.software,
      status: 'cleared',
      paymentReference: `SAAS-${m}`,
      createdAt: `${m}-09T13:00:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-${pad2(Math.min(11, maxDay))}`,
      description: 'LinkedIn & Search Performance Campaigns',
      merchant: 'Google & LinkedIn Ads',
      categoryId: 'cat-exp-marketing',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.mktg,
      status: 'cleared',
      paymentReference: `ADS-${m}`,
      createdAt: `${m}-${pad2(Math.min(11, maxDay))}T16:40:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-${pad2(Math.min(14, maxDay))}`,
      description: 'Client Workshop Travel & Hospitality',
      merchant: 'IndiGo / Marriott',
      categoryId: 'cat-exp-travel',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.travel,
      status: 'cleared',
      paymentReference: `TRV-${m}`,
      createdAt: `${m}-${pad2(Math.min(14, maxDay))}T18:00:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-${pad2(Math.min(18, maxDay))}`,
      description: 'GST Filing & Chartered Accountancy',
      merchant: 'Mehta & Associates CA',
      categoryId: 'cat-exp-legal',
      accountId: 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.legal,
      status: 'cleared',
      paymentReference: `CA-${m}`,
      createdAt: `${m}-${pad2(Math.min(18, maxDay))}T12:30:00Z`,
    });

    transactions.push({
      id: nextTxId(),
      type: 'expense',
      date: `${m}-${pad2(Math.min(22, maxDay))}`,
      description: 'Office Supplies & Peripherals',
      merchant: 'Studio Petty Operations',
      categoryId: 'cat-exp-ops',
      accountId: idx % 2 === 0 ? 'acc-cash' : 'acc-hdfc',
      currency: 'INR',
      amountMinor: p.ops,
      status: 'cleared',
      paymentReference: `OPS-${m}`,
      createdAt: `${m}-${pad2(Math.min(22, maxDay))}T15:10:00Z`,
    });

    // Quarterly reserve transfer (excluded from revenue/expenses)
    if (idx % 3 === 2) {
      const transferDate = `${m}-${pad2(Math.min(25, maxDay))}`;
      transactions.push({
        id: nextTxId(),
        type: 'transfer',
        date: transferDate,
        description: 'Quarterly Surplus Transfer to ICICI Reserve',
        accountId: 'acc-hdfc',
        toAccountId: 'acc-icici',
        currency: 'INR',
        amountMinor: 12_500_000, // ₹1,25,000
        status: 'cleared',
        paymentReference: `TRF-${m}`,
        notes: 'Internal treasury reserve allocation',
        createdAt: `${transferDate}T17:00:00Z`,
      });
    }
  });

  // Add one Wise USD -> HDFC INR transfer in Nov
  transactions.push({
    id: nextTxId(),
    type: 'transfer',
    date: '2026-11-18',
    description: 'Repatriate USD Consulting Balance to HDFC',
    accountId: 'acc-wise',
    toAccountId: 'acc-hdfc',
    currency: 'USD',
    amountMinor: 250_000, // $2,500
    appliedExchangeRate: 84.5,
    exchangeRateDate: '2026-11-18',
    convertedCurrency: 'INR',
    convertedAmountMinor: 21_125_000,
    status: 'cleared',
    paymentReference: 'WISE-INR-1118',
    createdAt: '2026-11-18T14:00:00Z',
  });

  // Build 28 realistic Invoices across Jan..Dec 2026.
  // Paid & partially paid invoices generate linked income transactions so revenue & payments never double-count.
  interface InvoiceSeedSpec {
    num: string;
    customerId: string;
    issueDate: string;
    dueDate: string;
    currency: CurrencyCode;
    desc: string;
    qty: number;
    unitMinor: number;
    discountMinor?: number;
    taxRate: number;
    mode: 'paid' | 'partial' | 'unpaid' | 'overdue' | 'draft' | 'cancelled';
    payDate?: string;
    partialRatio?: number;
    accountId?: string;
  }

  const invoiceSpecs: InvoiceSeedSpec[] = [
    { num: 'INV-2026-001', customerId: 'cust-1', issueDate: '2026-01-08', dueDate: '2026-01-23', currency: 'INR', desc: 'FinBridge Core Payment Portal Architecture', qty: 1, unitMinor: 16_000_000, taxRate: 18, mode: 'paid', payDate: '2026-01-20' },
    { num: 'INV-2026-002', customerId: 'cust-2', issueDate: '2026-01-18', dueDate: '2026-02-02', currency: 'INR', desc: 'Fleet Telemetry Dashboard UI Sprint', qty: 1, unitMinor: 12_500_000, taxRate: 18, mode: 'paid', payDate: '2026-01-30' },
    { num: 'INV-2026-003', customerId: 'cust-4', issueDate: '2026-02-05', dueDate: '2026-02-20', currency: 'INR', desc: 'Patient Onboarding Redesign', qty: 1, unitMinor: 14_000_000, taxRate: 18, mode: 'paid', payDate: '2026-02-18' },
    { num: 'INV-2026-004', customerId: 'cust-3', issueDate: '2026-02-14', dueDate: '2026-03-01', currency: 'USD', desc: 'Cloud Cost Observability Module', qty: 1, unitMinor: 240_000, taxRate: 0, mode: 'paid', payDate: '2026-02-27', accountId: 'acc-wise' },
    { num: 'INV-2026-005', customerId: 'cust-6', issueDate: '2026-03-04', dueDate: '2026-03-19', currency: 'INR', desc: 'Checkout Funnel Conversion Audit & Build', qty: 1, unitMinor: 18_500_000, discountMinor: 500_000, taxRate: 18, mode: 'paid', payDate: '2026-03-17' },
    { num: 'INV-2026-006', customerId: 'cust-8', issueDate: '2026-03-16', dueDate: '2026-03-31', currency: 'INR', desc: 'Solar Grid Analytics MVP', qty: 1, unitMinor: 21_000_000, taxRate: 18, mode: 'paid', payDate: '2026-03-29' },
    { num: 'INV-2026-007', customerId: 'cust-9', issueDate: '2026-04-06', dueDate: '2026-04-21', currency: 'INR', desc: 'Interactive LMS Assessment Engine', qty: 1, unitMinor: 15_500_000, taxRate: 18, mode: 'paid', payDate: '2026-04-19' },
    { num: 'INV-2026-008', customerId: 'cust-5', issueDate: '2026-04-18', dueDate: '2026-05-03', currency: 'EUR', desc: 'SEPA Settlement Reconciliation UI', qty: 1, unitMinor: 210_000, taxRate: 0, mode: 'paid', payDate: '2026-04-30' },
    { num: 'INV-2026-009', customerId: 'cust-11', issueDate: '2026-05-05', dueDate: '2026-05-20', currency: 'INR', desc: 'Omnichannel Inventory Sync Service', qty: 1, unitMinor: 17_500_000, taxRate: 18, mode: 'paid', payDate: '2026-05-18' },
    { num: 'INV-2026-010', customerId: 'cust-12', issueDate: '2026-05-19', dueDate: '2026-06-03', currency: 'INR', desc: 'Driver Payout Wallet Frontend', qty: 1, unitMinor: 19_000_000, taxRate: 18, mode: 'paid', payDate: '2026-06-01' },
    { num: 'INV-2026-011', customerId: 'cust-10', issueDate: '2026-06-08', dueDate: '2026-06-23', currency: 'USD', desc: 'Portfolio Backtesting Charts Suite', qty: 1, unitMinor: 290_000, taxRate: 0, mode: 'paid', payDate: '2026-06-21', accountId: 'acc-wise' },
    { num: 'INV-2026-012', customerId: 'cust-1', issueDate: '2026-06-15', dueDate: '2026-06-30', currency: 'INR', desc: 'Treasury Ledger Phase 2 Delivery', qty: 1, unitMinor: 22_000_000, taxRate: 18, mode: 'paid', payDate: '2026-06-28' },
    { num: 'INV-2026-013', customerId: 'cust-16', issueDate: '2026-06-22', dueDate: '2026-07-07', currency: 'INR', desc: 'Print Ordering Portal (Scope Cancelled)', qty: 1, unitMinor: 9_000_000, taxRate: 18, mode: 'cancelled' },
    { num: 'INV-2026-014', customerId: 'cust-7', issueDate: '2026-07-10', dueDate: '2026-07-25', currency: 'GBP', desc: 'UK VAT Reporting Component Library', qty: 1, unitMinor: 165_000, taxRate: 0, mode: 'paid', payDate: '2026-07-24' },
    { num: 'INV-2026-015', customerId: 'cust-14', issueDate: '2026-08-04', dueDate: '2026-08-19', currency: 'INR', desc: 'Lab Workflow Data Pipeline UI', qty: 1, unitMinor: 19_500_000, taxRate: 18, mode: 'paid', payDate: '2026-08-16' },
    { num: 'INV-2026-016', customerId: 'cust-2', issueDate: '2026-08-21', dueDate: '2026-09-05', currency: 'INR', desc: 'Dispatch Route Optimizer v2', qty: 1, unitMinor: 16_500_000, taxRate: 18, mode: 'paid', payDate: '2026-09-02' },
    { num: 'INV-2026-017', customerId: 'cust-6', issueDate: '2026-09-07', dueDate: '2026-09-22', currency: 'INR', desc: 'Merchant Analytics Console', qty: 1, unitMinor: 24_000_000, taxRate: 18, mode: 'paid', payDate: '2026-09-20' },
    { num: 'INV-2026-018', customerId: 'cust-15', issueDate: '2026-09-18', dueDate: '2026-10-03', currency: 'USD', desc: 'LP Investor Reporting Portal', qty: 1, unitMinor: 310_000, taxRate: 0, mode: 'paid', payDate: '2026-10-01', accountId: 'acc-wise' },
    { num: 'INV-2026-019', customerId: 'cust-4', issueDate: '2026-10-05', dueDate: '2026-10-20', currency: 'INR', desc: 'Telehealth Video Consultation Flow', qty: 1, unitMinor: 21_500_000, taxRate: 18, mode: 'paid', payDate: '2026-10-18' },
    { num: 'INV-2026-020', customerId: 'cust-9', issueDate: '2026-10-16', dueDate: '2026-10-31', currency: 'INR', desc: 'Student Cohort Progress Engine', qty: 1, unitMinor: 17_000_000, taxRate: 18, mode: 'paid', payDate: '2026-10-29' },
    { num: 'INV-2026-021', customerId: 'cust-12', issueDate: '2026-10-28', dueDate: '2026-11-12', currency: 'INR', desc: 'EV Charging Utilization Dashboard', qty: 1, unitMinor: 22_000_000, taxRate: 18, mode: 'overdue' },
    { num: 'INV-2026-022', customerId: 'cust-8', issueDate: '2026-11-03', dueDate: '2026-11-18', currency: 'INR', desc: 'Inverter Health Monitoring Web App', qty: 1, unitMinor: 25_000_000, taxRate: 18, mode: 'paid', payDate: '2026-11-16' },
    { num: 'INV-2026-023', customerId: 'cust-11', issueDate: '2026-11-10', dueDate: '2026-11-25', currency: 'INR', desc: 'POS Billing Tablet Interface', qty: 1, unitMinor: 16_000_000, taxRate: 18, mode: 'overdue' },
    { num: 'INV-2026-024', customerId: 'cust-13', issueDate: '2026-11-14', dueDate: '2026-12-04', currency: 'EUR', desc: 'B2B Luxury Lookbook Storefront', qty: 1, unitMinor: 220_000, taxRate: 0, mode: 'overdue' },
    { num: 'INV-2026-025', customerId: 'cust-14', issueDate: '2026-11-20', dueDate: '2026-12-20', currency: 'INR', desc: 'Clinical Trial Milestone Tracker (50% Advance)', qty: 1, unitMinor: 26_000_000, taxRate: 18, mode: 'partial', payDate: '2026-11-26', partialRatio: 0.5 },
    { num: 'INV-2026-026', customerId: 'cust-1', issueDate: '2026-12-01', dueDate: '2026-12-16', currency: 'INR', desc: 'FinBridge Compliance Audit Module', qty: 1, unitMinor: 24_000_000, taxRate: 18, mode: 'partial', payDate: '2026-12-06', partialRatio: 0.6 },
    { num: 'INV-2026-027', customerId: 'cust-6', issueDate: '2026-12-04', dueDate: '2026-12-28', currency: 'INR', desc: 'Q4 Festive Analytics & Forecasting Build', qty: 1, unitMinor: 28_000_000, taxRate: 18, mode: 'unpaid' },
    { num: 'INV-2026-028', customerId: 'cust-10', issueDate: '2026-12-09', dueDate: '2027-01-08', currency: 'USD', desc: 'Real-Time Risk Exposure Cockpit (Draft)', qty: 1, unitMinor: 350_000, taxRate: 0, mode: 'draft' },
  ];

  invoiceSpecs.forEach((spec, idx) => {
    const invId = `inv-${String(idx + 1).padStart(3, '0')}`;
    const lineId = `li-${invId}-1`;
    const subtotal = Math.round(spec.qty * spec.unitMinor);
    const discount = spec.discountMinor ?? 0;
    const taxable = subtotal - discount;
    const tax = Math.round(taxable * (spec.taxRate / 100));
    const total = taxable + tax;

    const payments: Invoice['payments'] = [];

    if (spec.mode === 'paid' || spec.mode === 'partial') {
      const payDate = spec.payDate ?? spec.dueDate;
      const paidAmount =
        spec.mode === 'paid' ? total : Math.round(total * (spec.partialRatio ?? 0.5));
      const payId = `pay-${invId}-1`;
      const txId = nextTxId();
      const accountId = spec.accountId ?? 'acc-hdfc';
      const customer = CUSTOMERS.find((c) => c.id === spec.customerId);

      payments.push({
        id: payId,
        invoiceId: invId,
        date: payDate,
        amountMinor: paidAmount,
        accountId,
        transactionId: txId,
        reference: `PAY-${spec.num}`,
        notes: spec.mode === 'partial' ? 'Partial settlement received' : 'Full invoice settlement',
        createdAt: `${payDate}T14:00:00Z`,
      });

      transactions.push({
        id: txId,
        type: 'income',
        date: payDate,
        description: `Payment for ${spec.num} — ${customer?.company ?? 'Client'}`,
        merchant: customer?.company,
        categoryId: idx % 3 === 1 ? 'cat-inc-design' : 'cat-inc-consulting',
        accountId,
        currency: spec.currency,
        amountMinor: paidAmount,
        ...fxLock(spec.currency, paidAmount, payDate),
        status: 'cleared',
        paymentReference: `PAY-${spec.num}`,
        invoiceId: invId,
        invoicePaymentId: payId,
        createdAt: `${payDate}T14:00:00Z`,
      });
    }

    invoices.push({
      id: invId,
      invoiceNumber: spec.num,
      customerId: spec.customerId,
      issueDate: spec.issueDate,
      dueDate: spec.dueDate,
      currency: spec.currency,
      lineItems: [
        {
          id: lineId,
          description: spec.desc,
          quantity: spec.qty,
          unitPriceMinor: spec.unitMinor,
        },
      ],
      discountMinor: discount,
      taxRatePercent: spec.taxRate,
      notes: 'Thank you for partnering with Monetra Studio. Bank transfer preferred.',
      isDraft: spec.mode === 'draft',
      isCancelled: spec.mode === 'cancelled',
      payments,
      createdAt: `${spec.issueDate}T10:00:00Z`,
    });
  });

  // Sort transactions newest first
  transactions.sort((a, b) => b.date.localeCompare(a.date));

  return { invoices, transactions };
}

const SUBSCRIPTIONS: Subscription[] = [
  { id: 'sub-1', name: 'AWS Production Cloud', provider: 'Amazon Web Services', categoryId: 'cat-exp-cloud', amountMinor: 35_000, currency: 'USD', frequency: 'monthly', nextBillingDate: '2026-12-18', accountId: 'acc-wise', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-2', name: 'Figma Organization (6 seats)', provider: 'Figma', categoryId: 'cat-exp-software', amountMinor: 27_000, currency: 'USD', frequency: 'monthly', nextBillingDate: '2026-12-15', accountId: 'acc-wise', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-3', name: 'Linear Plus Workspace', provider: 'Linear', categoryId: 'cat-exp-software', amountMinor: 12_000, currency: 'USD', frequency: 'monthly', nextBillingDate: '2026-12-20', accountId: 'acc-wise', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-4', name: 'GitHub Team Plan', provider: 'GitHub', categoryId: 'cat-exp-software', amountMinor: 4_800, currency: 'USD', frequency: 'monthly', nextBillingDate: '2026-12-24', accountId: 'acc-wise', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-5', name: 'Google Workspace Business', provider: 'Google', categoryId: 'cat-exp-software', amountMinor: 920_000, currency: 'INR', frequency: 'monthly', nextBillingDate: '2026-12-19', accountId: 'acc-hdfc', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-6', name: 'Vercel Pro Hosting', provider: 'Vercel', categoryId: 'cat-exp-cloud', amountMinor: 10_000, currency: 'USD', frequency: 'monthly', nextBillingDate: '2026-12-22', accountId: 'acc-wise', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-7', name: 'Notion Plus Team', provider: 'Notion', categoryId: 'cat-exp-software', amountMinor: 9_600, currency: 'USD', frequency: 'monthly', nextBillingDate: '2027-01-02', accountId: 'acc-wise', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-8', name: 'Sentry Error Monitoring', provider: 'Sentry', categoryId: 'cat-exp-cloud', amountMinor: 8_900, currency: 'USD', frequency: 'monthly', nextBillingDate: '2027-01-04', accountId: 'acc-wise', status: 'active', createdAt: '2026-02-01T09:00:00Z' },
  { id: 'sub-9', name: 'RazorpayX Payroll Platform', provider: 'Razorpay', categoryId: 'cat-exp-legal', amountMinor: 450_000, currency: 'INR', frequency: 'monthly', nextBillingDate: '2027-01-01', accountId: 'acc-hdfc', status: 'active', createdAt: '2026-01-01T09:00:00Z' },
  { id: 'sub-10', name: 'JetBrains All Products Pack', provider: 'JetBrains', categoryId: 'cat-exp-software', amountMinor: 64_900, currency: 'USD', frequency: 'yearly', nextBillingDate: '2027-02-15', accountId: 'acc-wise', status: 'active', createdAt: '2026-02-15T09:00:00Z' },
  { id: 'sub-11', name: 'Legacy CRM Suite', provider: 'OldCRM', categoryId: 'cat-exp-software', amountMinor: 15_000, currency: 'USD', frequency: 'monthly', nextBillingDate: '2026-10-01', accountId: 'acc-wise', status: 'cancelled', notes: 'Replaced with Notion CRM', createdAt: '2026-01-01T09:00:00Z' },
];

const BUDGETS: Budget[] = [
  { id: 'bud-1', categoryId: 'cat-exp-payroll', month: '2026-12', allocatedMinor: 28_000_000, currency: 'INR' },
  { id: 'bud-2', categoryId: 'cat-exp-cloud', month: '2026-12', allocatedMinor: 5_200_000, currency: 'INR' }, // 93% warning
  { id: 'bud-3', categoryId: 'cat-exp-software', month: '2026-12', allocatedMinor: 3_500_000, currency: 'INR' }, // 84% warning
  { id: 'bud-4', categoryId: 'cat-exp-office', month: '2026-12', allocatedMinor: 4_000_000, currency: 'INR' },
  { id: 'bud-5', categoryId: 'cat-exp-marketing', month: '2026-12', allocatedMinor: 3_500_000, currency: 'INR' }, // 125% exceeded!
  { id: 'bud-6', categoryId: 'cat-exp-travel', month: '2026-12', allocatedMinor: 2_500_000, currency: 'INR' },
  { id: 'bud-7', categoryId: 'cat-exp-legal', month: '2026-12', allocatedMinor: 1_500_000, currency: 'INR' },
  { id: 'bud-8', categoryId: 'cat-exp-ops', month: '2026-12', allocatedMinor: 2_000_000, currency: 'INR' },
];

const GOALS: FinancialGoal[] = [
  {
    id: 'goal-1',
    name: '6-Month Emergency Operating Reserve',
    category: 'emergency_reserve',
    targetAmountMinor: 150_000_000, // ₹15,00,000
    currentAmountMinor: 108_000_000,
    currency: 'INR',
    targetDate: '2027-06-30',
    status: 'active',
    notes: 'Held in ICICI Reserve Savings; tracked manually against reserve milestones.',
    contributions: [
      { id: 'gc-1', date: '2026-03-25', amountMinor: 35_000_000, note: 'Q1 reserve allocation' },
      { id: 'gc-2', date: '2026-06-25', amountMinor: 38_000_000, note: 'Q2 reserve allocation' },
      { id: 'gc-3', date: '2026-09-25', amountMinor: 35_000_000, note: 'Q3 reserve allocation' },
    ],
    createdAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'goal-2',
    name: 'Engineering Workstation Refresh (4 MacBooks)',
    category: 'equipment',
    targetAmountMinor: 72_000_000, // ₹7,20,000
    currentAmountMinor: 54_000_000,
    currency: 'INR',
    targetDate: '2027-02-15',
    status: 'active',
    contributions: [
      { id: 'gc-4', date: '2026-08-10', amountMinor: 24_000_000, note: 'Initial hardware set-aside' },
      { id: 'gc-5', date: '2026-11-10', amountMinor: 30_000_000, note: 'Nov surplus allocation' },
    ],
    createdAt: '2026-04-01T09:00:00Z',
  },
  {
    id: 'goal-3',
    name: 'FY 2026 Studio Revenue Target',
    category: 'revenue_target',
    targetAmountMinor: 550_000_000, // ₹55,00,000
    currentAmountMinor: 518_500_000,
    currency: 'INR',
    targetDate: '2026-12-31',
    status: 'active',
    contributions: [
      { id: 'gc-6', date: '2026-06-30', amountMinor: 255_000_000, note: 'H1 Milestone check-in' },
      { id: 'gc-7', date: '2026-11-30', amountMinor: 263_500_000, note: 'Through Nov collections' },
    ],
    createdAt: '2026-01-01T09:00:00Z',
  },
  {
    id: 'goal-4',
    name: 'Bengaluru Satellite Studio Expansion',
    category: 'expansion',
    targetAmountMinor: 100_000_000, // ₹10,00,000
    currentAmountMinor: 28_000_000,
    currency: 'INR',
    targetDate: '2027-09-30',
    status: 'active',
    contributions: [
      { id: 'gc-8', date: '2026-10-15', amountMinor: 28_000_000, note: 'Seed expansion fund' },
    ],
    createdAt: '2026-09-01T09:00:00Z',
  },
  {
    id: 'goal-5',
    name: 'Annual Tax & Audit Reserve',
    category: 'savings_target',
    targetAmountMinor: 45_000_000, // ₹4,50,000
    currentAmountMinor: 45_000_000,
    currency: 'INR',
    targetDate: '2026-12-15',
    status: 'completed',
    contributions: [
      { id: 'gc-9', date: '2026-11-01', amountMinor: 45_000_000, note: 'Fully funded for FY26' },
    ],
    createdAt: '2026-02-01T09:00:00Z',
  },
];

export function createMonetraStudioSeed(): AppDatabase {
  const { invoices, transactions } = buildInvoicesAndTransactions();

  return {
    version: 1,
    workspaceId: 'ws-monetra-studio',
    profile: {
      id: 'user-founder-1',
      fullName: 'Adit Kude',
      email: 'adit@monetrastudio.in',
      role: 'Founder & Managing Partner',
    },
    settings: {
      businessName: 'Monetra Studio',
      businessType: 'Digital Services & Software Consulting',
      businessEmail: 'billing@monetrastudio.in',
      businessAddress: 'Level 7, Trade Tower, BKC, Mumbai 400051, India',
      taxId: '27AAACM9012F1Z8',
      reportingCurrency: 'INR',
      theme: 'dark',
      dateFormat: 'DD/MM/YYYY',
      notifications: {
        overdueInvoices: true,
        budgetWarnings: true,
        upcomingRenewals: true,
      },
    },
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    transactions,
    customers: CUSTOMERS,
    invoices,
    subscriptions: SUBSCRIPTIONS,
    budgets: BUDGETS,
    goals: GOALS,
    exchangeRates: EXCHANGE_RATES,
    dismissedAnomalyIds: [],
    readNotificationIds: [],
    plannedCashFlowItems: [
      {
        id: 'plan-1',
        type: 'outflow',
        title: 'Q1 Annual Insurance & Compliance Renewal',
        amountMinor: 4_500_000, // ₹45,000
        currency: 'INR',
        expectedDate: '2027-01-20',
        notes: 'Estimated annual cyber & liability policy renewal',
      },
      {
        id: 'plan-2',
        type: 'inflow',
        title: 'Kovai Phase 3 Retainer Expansion (Planned)',
        amountMinor: 12_000_000, // ₹1,20,000
        currency: 'INR',
        expectedDate: '2027-02-05',
        notes: 'Planned expansion milestone awaiting signed SOW',
      },
    ],
  };
}
