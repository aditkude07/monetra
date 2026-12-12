# Monetra — Technical Interview & Architecture Guide

## 1. 60-Second Project Pitch
> "I built **Monetra**, a business finance, invoicing, and cash-flow analytics platform designed for studios, agencies, and startups. A core engineering constraint in fintech software is numerical precision and state consistency, so I built a deterministic financial engine in TypeScript using **integer minor units** (`paise`/`cents`) with overflow guards to eliminate floating-point drift across multi-currency ledgers, partial invoice settlements, and CSV exports. On top of that ledger, I implemented statistical anomaly detection using Interquartile Range (IQR) and 3-month moving averages, a 30/60/90-day three-scenario cash-flow forecaster, a pure-white printable invoice generator, and a read-only AI Insights workspace backed by a Supabase Edge Function architecture for Gemini—plus an isolated IndexedDB Local Demo Mode with non-destructive migrations so recruiters can explore 12 months of synthetic records immediately without cloud credentials."

---

## 2. Verified Resume Bullet Points
- **Engineered a full-stack fintech analytics platform (React 19, TypeScript, Vite, Tailwind CSS, Recharts)** featuring integer minor-unit monetary arithmetic, multi-currency INR (`en-IN`)/USD/EUR/GBP tracking, partial invoice payment state machines, and OWASP formula-safe CSV / white print-ready PDF exports.
- **Implemented deterministic anomaly detection (IQR outlier fencing, 3-month trailing moving averages, duplicate proximity checks) and 30/60/90-day scenario forecasting** (Optimistic, Base, Conservative) backed by 27 automated Vitest unit & integrity tests.
- **Designed a dual-mode persistence architecture** combining non-destructive IndexedDB local demo storage with PostgreSQL migrations, Row-Level Security (RLS), atomic `FOR UPDATE` RPCs (`record_invoice_payment`, `record_account_transfer`), and a rate-limited Supabase Edge Function proxy for Google Gemini.

---

## 3. Architecture & Technology Decisions

### Why React 19 + TypeScript?
Strict TypeScript (`strict: true`, `noUnusedLocals`) enforces compile-time guarantees across monetary minor units (`amountMinor: number`), currency codes (`'INR' | 'USD' | 'EUR' | 'GBP'`), and derived invoice statuses. Route-level `React.lazy` splitting keeps secondary pages (Reports, Invoices, Settings) out of the initial critical bundle.

### Why Integer Minor Units (`src/lib/finance/money.ts`)?
JavaScript `number` uses IEEE-754 binary64 floating point where `0.1 + 0.2 === 0.30000000000000004`. Converting inputs via `toMinorUnits` (with `MAX_SAFE_MAJOR_AMOUNT` overflow checks) stores `₹1,250.75` as `125075` paise. All additions, subtractions, and sums occur as exact integers.

### Why Dual-Mode Persistence (`IndexedDB` + `Supabase`)?
- **IndexedDB (`idb`)** enables zero-setup portfolio exploration with realistic persistence across page reloads while staying strictly isolated from cloud accounts.
- **Supabase PostgreSQL** provides normalized relational tables, `BIGINT` minor-unit columns, `auth.uid()` RLS policies, and transactional PL/pgSQL RPCs (`0002_atomic_financial_ops.sql`) when cloud credentials are configured.

### Preventing Double-Counted Revenue & Transfers
- **Transfers:** Transactions with `type === 'transfer'` debit `accountId` and credit `toAccountId` inside `computeAccountBalances`, while `computePeriodMetrics` explicitly skips transfers so moving funds between bank and reserve accounts never inflates Revenue or Expenses.
- **Invoice Payments:** Recording a payment (`validateInvoicePayment` locally, `record_invoice_payment` RPC in Postgres) atomically creates one `invoice_payments` entry and one 1:1 linked `income` transaction (`invoiceId`, `invoicePaymentId`), blocking overpayments, draft/cancelled invoices, and duplicate references.

---

## 4. Real Engineering Challenges Encountered & Fixed

1. **Hook Ordering Bug in `AccountsPage.tsx` (Phase 1):**
   - *What failed:* `npm run lint` failed with `react-hooks/rules-of-hooks`.
   - *Diagnosis:* `useMemo` for `selectedHistory` was declared below an early `if (!db) return null;` guard.
   - *Fix & Verification:* Moved `useMemo` above the early return with a null check inside the memo; re-ran ESLint with 0 errors.

2. **Vitest Sandbox `EPERM` on `C:\package.json` & `tsc -b` Declaration Errors (Phase 1):**
   - *What failed:* `vitest` using `jsdom` attempted to walk outside the workspace root (`EPERM`), and `tsc -b` flagged `ImportMeta.env` and `path`/`__dirname`.
   - *Diagnosis:* Pure finance tests had no DOM dependency, and `src/vite-env.d.ts` + `import.meta.url` resolution were missing.
   - *Fix & Verification:* Switched Vitest to `environment: 'node'`, added `src/vite-env.d.ts`, and updated `vite.config.ts`/`vitest.config.ts` to use `new URL('./src', import.meta.url)`.

3. **Chart Y-Axis Tick Wrapping & Table Overflow at 1440px (Phase 1 Browser QA):**
   - *What failed:* Live Chromium inspection caught `"₹10.00\nL"` wrapping onto two lines and the Transactions `Delete` button scrolling slightly past the container edge at `1440×900`.
   - *Fix & Verification:* Widened Recharts `YAxis` to `72px`, balanced the Dashboard secondary row to 3×4 columns, and tightened Transactions cell padding (`px-3`). Verified single-line ticks and full table fit in Chromium.

4. **Negative Petty Cash Seed Balance & Safe Migration (Phases 1–2):**
   - *What failed:* `Studio Petty Cash` opened at `₹35,000` against `₹1,04,500` in annual expenses (`-₹69,500`).
   - *Fix & Verification:* Raised seed opening balance to `₹1,50,000.00` and implemented `migrateAppDatabase` (`src/lib/persistence/migrations.ts`) to upgrade only untouched seed profiles (`Adit Kulkarni` -> `Adit Kude`, `3_500_000` -> `15_000_000`) without touching user-edited data. Verified via `migrations.test.ts` and browser reload checks.

---

## 5. 18 High-Probability Technical Interview Q&A

1. **How does Monetra prevent floating-point rounding bugs in financial totals?**
   All currency values are converted at the boundary via `toMinorUnits` (`src/lib/finance/money.ts`) into integer minor units (`BIGINT` in PostgreSQL) and formatted with `Intl.NumberFormat('en-IN')` for display.
2. **How do you handle JavaScript integer overflow?**
   `toMinorUnits` enforces `MAX_SAFE_MAJOR_AMOUNT = Math.floor(Number.MAX_SAFE_INTEGER / 100)` and checks `Number.isSafeInteger(minor)`, throwing explicitly on overflow.
3. **Why don't internal account transfers appear in Revenue or Expenses?**
   `computePeriodMetrics` skips `tx.type === 'transfer'`, whereas `computeAccountBalances` debits `accountId` and credits `toAccountId`.
4. **How do you prevent double-counting when an invoice is paid?**
   Payments are validated (`validateInvoicePayment`) and stored inside `invoice.payments` with a 1:1 `transactionId` pointing to a single `income` ledger record. Cash-basis revenue sums `income` transactions; unpaid invoice balances remain separate in Accounts Receivable.
5. **How does PostgreSQL ensure invoice payments are safe under concurrent clicks?**
   `record_invoice_payment` (`0002_atomic_financial_ops.sql`) locks the invoice row using `SELECT ... FOR UPDATE OF i`, verifies ownership via `auth.uid()`, checks duplicate `(invoice_id, reference)` uniqueness, and inserts both `transactions` and `invoice_payments` in one transaction.
6. **How do you prevent deadlocks during concurrent account transfers?**
   `record_account_transfer` acquires row locks on both accounts in deterministic UUID order (`LEAST(from, to)`, `GREATEST(from, to)`) using `ORDER BY a.id FOR UPDATE`.
7. **How does Monetra handle historical multi-currency transactions if FX rates change today?**
   `convertTransactionMinor` (`src/lib/finance/currency.ts`) checks locked historical fields (`convertedAmountMinor`, `appliedExchangeRate`) before consulting the manual `ExchangeRate` table.
8. **What happens if a currency pair has no configured exchange rate?**
   `convertAmountMinor` returns `{ ok: false, source: 'missing_rate', missingPair }`. Monetra never invents rates; it excludes unconverted records from converted totals and renders a warning banner linking to Settings.
9. **How does IQR anomaly detection work, and why require $n \ge 8$?**
   `detectFinancialAnomalies` (`src/lib/finance/anomalies.ts`) computes $Q_1$, $Q_3$, and $\text{IQR} = Q_3 - Q_1$, flagging recent expenses exceeding $Q_3 + 1.5 \times \text{IQR}$ and $2\times$ median. Requiring $n \ge 8$ prevents noisy false positives on small ledgers.
10. **How do you detect sudden category spend spikes?**
    It computes a 3-month trailing moving average across prior months (requiring 3 full baseline months) and flags current-month increases $\ge 35\%$.
11. **How do Optimistic, Base Case, and Conservative cash-flow scenarios differ?**
    All start from confirmed as-of-date cash (`tx.date <= asOfDate`). Optimistic assumes timely collections and `+10%` recurring inflows / `-8%` operating spend; Base uses trailing 3M averages; Conservative applies configurable `+N` day invoice delays (`21` days default), `-12%` recurring inflows, and `+12%` expense buffers.
12. **How do you protect Gemini API keys and customer PII?**
    `GEMINI_API_KEY` lives only in Deno server secrets (`supabase/functions/ai-insights/index.ts`), never in `VITE_*` variables. Only sanitized numeric aggregates are sent, wrapped in prompt-injection boundaries (`<VERIFIED_FINANCIAL_SNAPSHOT>`, `<USER_QUESTION>`).
13. **Why does Monetra not fake Gemini responses when no API key is configured?**
    Transparency builds trust in fintech tools: `askFinancialAssistant` runs `runDeterministicFinancialAssistant` and badges every response clearly as `Deterministic Ledger Analysis`.
14. **How is CSV formula injection prevented?**
    `sanitizeCsvCell` (`src/lib/finance/calculations.ts`) inspects strings starting with `=`, `+`, `-`, `@`, `\t`, or `\r` and prefixes them with `'` unless the value is a valid negative number literal like `-1250.00`.
15. **How does the printable invoice stay white when the app is in Dark Mode?**
    `InvoiceDocument.tsx` uses explicit light Tailwind palette classes (`bg-white text-slate-900 border-slate-200`) independent of CSS theme variables, paired with `@media print` page rules in `src/index.css`.
16. **How did you migrate persisted IndexedDB data safely without wiping user edits?**
    `migrateAppDatabase` (`src/lib/persistence/migrations.ts`) uses idempotent equality checks—only updating `Adit Kulkarni` -> `Adit Kude` and untouched `3_500_000` petty cash balances.
17. **How are notifications deduplicated across page reloads?**
    `buildNotifications` (`src/lib/finance/notifications.ts`) assigns deterministic IDs (e.g., `notif-inv-overdue-${inv.id}`), deduplicates via a `Set`, and checks persisted `readNotificationIds`.
18. **How does Vercel handle React Router nested paths on browser refresh?**
    `vercel.json` defines a rewrite rule mapping `/(.*)` to `/index.html` along with security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
