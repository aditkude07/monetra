<div align="center">
  <img src="public/favicon.svg" alt="Monetra Logo" width="56" height="56" />
  <h1>Monetra</h1>
  <p><strong>Financial Clarity. Smarter Decisions.</strong></p>
  <p>A modern business finance, invoicing, anomaly detection, and cash-flow forecasting platform for small businesses, freelancers, and consulting studios.</p>
</div>

---

## Problem Statement & Solution

Small businesses and independent studios frequently track finances across disconnected spreadsheets, invoicing tools, and bank exports—leading to floating-point rounding discrepancies, double-counted invoice payments, unnoticed SaaS renewals, and poor cash visibility.

**Monetra** consolidates general-ledger transactions, multi-currency accounts, customer invoicing, monthly category budgets, subscription schedules, financial goals, statistical anomaly detection, and 30/60/90-day scenario cash-flow forecasting into one cohesive application backed by deterministic **integer minor-unit arithmetic**.

---

## Feature Overview & Verification Status

### Implemented and Verified (Local Portfolio Mode — IndexedDB)
- **Executive Dashboard:** 6 dynamically derived KPI cards (Total Cash, Revenue, Expenses, Net Income, Outstanding AR, Profit Margin) with sparklines, period comparisons, interactive legends, and rule-based Financial Health overview.
- **Unified Ledger & Accounts:** Income, Expense, and internal Account Transfer workflows (`Transactions`, `Income`, `Expenses`, `Accounts`), ensuring transfers update account balances without inflating revenue or expenses.
- **Customers & Invoicing:** Itemized invoice builder (discounts, configurable tax %, draft/issue/cancel states), full and partial payment recording with duplicate-reference and overpayment prevention, and a pure-white print/PDF-ready invoice document (`InvoiceDocument`).
- **Planning & Reporting:** Monthly category budgets with overspending warnings, recurring subscription run-rate estimates, manual financial goal tracking, and 8 audit-ready reports (`Income & Expense`, `Monthly Performance`, `Expense Categories`, `Cash Flow Statement`, `Budget vs Actual`, `Outstanding Invoices`, `Subscriptions`, `Customer Payments`) with OWASP formula-safe CSV export.
- **Multi-Currency Handling:** `INR` (`en-IN` Indian numbering system `L` / `Cr`), `USD`, `EUR`, and `GBP` with locked historical conversion rates and explicit warnings when manual exchange rates are missing.
- **Statistical Anomaly Detection:** Duplicate 3-day proximity detection, IQR (`Q3 + 1.5 × IQR`) expense outliers, 3-month trailing moving-average category spend spikes, subscription variance, budget overruns, overdue concentration, and cash reserve checks with persistent dismiss/restore.
- **30/60/90-Day Scenario Forecasting:** Optimistic, Base Case, and Conservative cash projections anchored to verified as-of-date cash balances, with configurable collection delays, planned inflows/outflows, and shortfall detection.
- **Read-Only AI Insights Workspace:** Interactive Q&A chat with 8 suggested financial prompts running on transparent **Deterministic Ledger Analysis** locally until cloud Gemini credentials are configured.
- **UX Polish & Accessibility:** Neutral charcoal Dark Mode (default) and Light Mode, responsive desktop/tablet/2-column mobile layouts, Notification Center (All/Unread, Mark all read), `Ctrl+K` keyboard-navigable Global Search, and non-destructive IndexedDB migrations.

### Implemented but Pending Live Cloud Verification
- **Supabase PostgreSQL, RLS & Atomic RPCs:** Version-controlled migrations (`0001_initial_schema.sql`, `0002_atomic_financial_ops.sql`) with Row-Level Security and atomic `record_invoice_payment` / `record_account_transfer` RPCs; email sign-in, sign-up, and password reset hooks in `AppContext`. Not yet verified against a live Supabase project.
- **Gemini AI Edge Function:** Server-side Deno function (`supabase/functions/ai-insights/index.ts`) using `gemini-2.5-flash` with rate limiting, payload caps, 12s timeout, and prompt-injection delimiters. Not yet verified against live Gemini servers.

---

## Technology Stack

- **Frontend:** React 19, TypeScript 5.8, Vite 6, React Router 7, Tailwind CSS 4
- **Visualization & UI:** Recharts 2.15, Lucide React, Motion 12, Sonner
- **Validation & Forms:** Zod 4 (`^4.6.7`), React Hook Form 7, `@hookform/resolvers` (`^5.9.2`)
- **Persistence & Cloud:** `idb` (IndexedDB Local Demo Mode), `@supabase/supabase-js`, Supabase Edge Functions (Deno)
- **Testing & CI:** Vitest 5 (`^5.1.2`), ESLint 9, GitHub Actions

---

## System Architecture

```mermaid
flowchart LR
  UI["React 19 + TypeScript UI<br/>(Dashboard, Ledger, Invoices, Forecast, AI Hub)"] --> Context["AppContext State & Derived Selectors"]
  Context --> Engine["Deterministic Finance Engine<br/>(Integer Minor Units, FX, Anomalies, Forecasting)"]
  Context --> Repo{"Dual-Mode Repository"}
  Repo -->|Local Demo Mode| IDB["IndexedDB (monetra_db_v1)<br/>+ Non-Destructive Migrations"]
  Repo -->|Cloud Mode| Supa["Supabase Auth + PostgreSQL<br/>(RLS + Atomic RPCs)"]
  UI -->|Sanitized Numeric Snapshot| AI["AI Client (Zod Validated)"]
  AI -->|Unconfigured| LocalAI["Deterministic Local Analyzer"]
  AI -->|Authenticated Cloud| Edge["Supabase Edge Function<br/>(ai-insights -> Gemini API)"]
```

---

## Financial, Statistical & Forecasting Methodology

1. **Integer Minor-Unit Arithmetic (`src/lib/finance/money.ts`):** All monetary inputs are converted to integer `paise`/`cents` (`toMinorUnits` with JavaScript `Number.MAX_SAFE_INTEGER` overflow guards) so sums, subtractions, taxes, and discounts never suffer IEEE-754 floating-point drift.
2. **Cash-Basis Consistency:** Revenue and Expenses reflect `income` and `expense` ledger records; `transfer` entries modify source/destination account balances only. Unpaid invoices remain in Accounts Receivable until payments are recorded.
3. **Anomaly Detection (`src/lib/finance/anomalies.ts`):**
   - **Expense Outliers:** Interquartile Range upper fence ($Q_3 + 1.5 \times \text{IQR}$) applied only when $n \ge 8$ expenses exist.
   - **Category Spend Spikes:** Compares current month category spend against a 3-month trailing moving average ($\ge 35\%$ jump threshold).
   - **Duplicate Check:** Flags identical `(type, accountId, amountMinor)` and matching merchant/description within 3 days.
   - All alerts are framed as items requiring review, never confirmed fraud.
4. **Scenario Forecasting (`src/lib/finance/forecasting.ts`):** Starts strictly from verified as-of-date cash balances (excluding future-dated entries), combining open invoices, active subscription run-rates, trailing 3-month operating averages, and user-defined planned items across **Optimistic**, **Base Case**, and **Conservative** (`+N` day delay) trajectories.
5. **AI Security & Privacy:** `GEMINI_API_KEY` stays strictly in Supabase Edge Function secrets (`Deno.env`). Requests transmit sanitized numeric summaries without customer emails, tax IDs, or private notes, and wrap prompts in `<VERIFIED_FINANCIAL_SNAPSHOT>` / `<USER_QUESTION>` boundaries.

---

## Database & Security Design

- **Schema (`supabase/migrations/0001_initial_schema.sql`):** Normalized tables (`workspaces`, `accounts`, `categories`, `customers`, `invoices`, `invoice_line_items`, `transactions`, `invoice_payments`, `subscriptions`, `budgets`, `financial_goals`, `exchange_rates`) using `BIGINT` minor units and `NUMERIC(18,6)` exchange rates, protected by `auth.uid()` Row-Level Security policies.
- **Atomic RPCs (`supabase/migrations/0002_atomic_financial_ops.sql`):** `record_invoice_payment` and `record_account_transfer` lock rows with `FOR UPDATE`, verify workspace ownership at the database boundary, prevent duplicate references and overpayments, and commit/roll back atomically.
- **CSV Injection Protection (`sanitizeCsvCell`):** Prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (excluding negative numbers like `-1250.00`) with `'` before RFC-4180 quoting.
- **Bounded Schema Validation (`Zod >= 4.6.7`):** Remediates `GHSA-mrhx-c7xc-m3w5` and enforces explicit maximum array/string/numeric bounds across invoice line items (`max 100`), AI response collections (`max 20`), and form inputs (`src/lib/validation/schemas.ts`, `src/lib/ai/geminiClient.ts`).

---

## Local Setup & Windows PowerShell Commands

### Prerequisites
- Node.js 22+ (tested on Node `v24.11.0`) and `npm.cmd`

### Installation & Development
```powershell
git clone <your-repo-url>
cd Monetra
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173`. Monetra launches immediately in **Local Demo Mode** with 12 months of synthetic **Monetra Studio** data.

### Environment Variables (Optional Cloud Mode)
Copy `.env.example` to `.env.local`:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key-placeholder
```
Never place `service_role` keys or `GEMINI_API_KEY` in `.env.local`.

### Testing, Linting & Build
```powershell
npx.cmd tsc --noEmit
npm.cmd run lint
npm.cmd run test
npm.cmd run build
```

---

## CI & Deployment (Vercel)

- **GitHub Actions (`.github/workflows/ci.yml`):** Automatically runs `npm ci`, `tsc --noEmit`, `eslint`, `vitest run`, and `vite build` on every push and pull request to `main` without requiring cloud secrets.
- **Vercel Deployment (`vercel.json`):** Configured with `npm run build`, output directory `dist`, SPA fallback rewrite (`/(.*) -> /index.html`) for nested React Router refreshes, and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## Known Limitations & Future Improvements
- **Dependency Audit Status:** Both `npm audit` (full dev + prod tree) and `npm audit --omit=dev` report **0 vulnerabilities** (`GHSA-mrhx-c7xc-m3w5` remediated via `zod@4.6.7`; `vitest` dev advisories remediated via `vitest@5.1.2`).
- **Cloud Verification:** Supabase multi-user RLS isolation, atomic RPC execution, and live Gemini responses require provisioning personal Supabase and Google AI Studio credentials.
- **Future Roadmap:** Automated bank-feed import (CSV/OFX reconciliation), multi-user team roles, and scheduled email digests.
