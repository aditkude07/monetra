import React from 'react';
import type { Customer, DateFormatPreference, Invoice, UserSettings } from '@/types/finance';
import { computeInvoiceSummary } from '@/lib/finance/calculations';
import { formatCurrency, formatDisplayDate } from '@/lib/finance/money';

interface InvoiceDocumentProps {
  invoice: Invoice;
  customer?: Customer;
  settings: UserSettings;
  dateFormat: DateFormatPreference;
  referenceDate: string;
}

const STATUS_PILL_STYLES: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partially_paid: 'bg-amber-50 text-amber-700 border-amber-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',
  unpaid: 'bg-sky-50 text-sky-700 border-sky-200',
  draft: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};

/**
 * Pure white business invoice document rendered independently of dashboard dark mode.
 * Designed for crisp browser Print / Save as PDF output across single or multi-page invoices.
 */
export const InvoiceDocument: React.FC<InvoiceDocumentProps> = ({
  invoice,
  customer,
  settings,
  dateFormat,
  referenceDate,
}) => {
  const summary = computeInvoiceSummary(invoice, referenceDate);

  return (
    <div className="invoice-print-document rounded-xl border border-slate-200 bg-white p-6 sm:p-8 text-slate-900 shadow-sm space-y-6 text-xs">
      {/* Header: Brand + Invoice Meta */}
      <div className="flex flex-col sm:flex-row justify-between gap-6 border-b border-slate-200 pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2.5">
            <svg viewBox="0 0 40 40" fill="none" className="h-8 w-8" aria-hidden="true">
              <rect width="40" height="40" rx="10" fill="#0F172A" />
              <path
                d="M8.5 29V12.5L16.5 22.5L23.5 14L31.5 29"
                stroke="#10B981"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15 29L23.5 19.5L31.5 11"
                stroke="#34D399"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="31.5" cy="11" r="2.25" fill="#34D399" />
            </svg>
            <div>
              <p className="text-base font-bold tracking-tight text-slate-900">Monetra</p>
              <p className="text-[10px] text-slate-500">Financial Clarity. Smarter Decisions.</p>
            </div>
          </div>

          <div className="pt-2 space-y-0.5 text-slate-600">
            <p className="font-semibold text-slate-900 text-sm">{settings.businessName}</p>
            <p>{settings.businessAddress}</p>
            <p>{settings.businessEmail}</p>
            {settings.taxId && <p className="text-slate-500">Tax / Reg ID: {settings.taxId}</p>}
          </div>
        </div>

        <div className="sm:text-right space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Commercial Invoice
          </p>
          <p className="text-xl font-bold tracking-tight text-slate-900">
            {invoice.invoiceNumber}
          </p>
          <span
            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              STATUS_PILL_STYLES[summary.status] ?? STATUS_PILL_STYLES.draft
            }`}
          >
            {summary.status.replace('_', ' ')}
          </span>
          <div className="pt-2 space-y-0.5 text-slate-600 tabular-nums">
            <p>
              <span className="text-slate-400">Issue Date:</span>{' '}
              {formatDisplayDate(invoice.issueDate, dateFormat)}
            </p>
            <p>
              <span className="text-slate-400">Due Date:</span>{' '}
              {formatDisplayDate(invoice.dueDate, dateFormat)}
            </p>
            <p>
              <span className="text-slate-400">Currency:</span> {invoice.currency}
            </p>
          </div>
        </div>
      </div>

      {/* Bill To */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-slate-50 border border-slate-200/80 p-4">
        <div className="space-y-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Billed To
          </p>
          <p className="font-semibold text-sm text-slate-900">{customer?.company ?? 'Customer'}</p>
          <p className="text-slate-600">
            {customer?.name} · {customer?.email}
          </p>
          {customer?.billingAddress && <p className="text-slate-500">{customer.billingAddress}</p>}
          {customer?.gstOrTaxId && <p className="text-slate-500">Tax ID: {customer.gstOrTaxId}</p>}
        </div>
        <div className="sm:text-right space-y-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Amount Summary
          </p>
          <p className="text-lg font-bold tabular-nums text-slate-900">
            {formatCurrency(summary.totalMinor, invoice.currency)}
          </p>
          <p className="text-slate-600 tabular-nums">
            Balance Due:{' '}
            <span className="font-semibold text-slate-900">
              {formatCurrency(summary.outstandingMinor, invoice.currency)}
            </span>
          </p>
        </div>
      </div>

      {/* Itemized Line Items */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 pr-3">Description</th>
              <th className="py-2.5 px-3 text-right">Qty</th>
              <th className="py-2.5 px-3 text-right">Unit Price</th>
              <th className="py-2.5 pl-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {invoice.lineItems.map((item) => (
              <tr key={item.id} className="break-inside-avoid">
                <td className="py-3 pr-3 font-medium text-slate-800">{item.description}</td>
                <td className="py-3 px-3 text-right tabular-nums text-slate-600">{item.quantity}</td>
                <td className="py-3 px-3 text-right tabular-nums text-slate-600">
                  {formatCurrency(item.unitPriceMinor, invoice.currency)}
                </td>
                <td className="py-3 pl-3 text-right tabular-nums font-semibold text-slate-900">
                  {formatCurrency(Math.round(item.quantity * item.unitPriceMinor), invoice.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals + Payments */}
      <div className="flex flex-col sm:flex-row justify-between gap-6 border-t border-slate-200 pt-4 break-inside-avoid">
        <div className="flex-1 space-y-2">
          {invoice.payments.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Payments Recorded
              </p>
              <div className="space-y-1">
                {invoice.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 rounded px-2.5 py-1.5">
                    <span>
                      {formatDisplayDate(p.date, dateFormat)} · Ref {p.reference}
                    </span>
                    <span className="font-semibold tabular-nums text-emerald-700">
                      -{formatCurrency(p.amountMinor, invoice.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {invoice.notes && (
            <div className="pt-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Notes & Payment Terms
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">{invoice.notes}</p>
            </div>
          )}
        </div>

        <div className="w-full sm:w-64 space-y-1.5 tabular-nums">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatCurrency(summary.subtotalMinor, invoice.currency)}</span>
          </div>
          {summary.discountMinor > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span>-{formatCurrency(summary.discountMinor, invoice.currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Tax ({invoice.taxRatePercent}%)</span>
            <span>{formatCurrency(summary.taxMinor, invoice.currency)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-slate-900 border-t border-slate-200 pt-2">
            <span>Total</span>
            <span>{formatCurrency(summary.totalMinor, invoice.currency)}</span>
          </div>
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Payments Received</span>
            <span>{formatCurrency(summary.paidMinor, invoice.currency)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-slate-900 bg-slate-100 rounded-md px-2.5 py-1.5">
            <span>Outstanding Balance</span>
            <span>{formatCurrency(summary.outstandingMinor, invoice.currency)}</span>
          </div>
        </div>
      </div>

      {/* Synthetic Sample Disclaimer */}
      <div className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[10.5px] text-slate-400">
        <span>Synthetic Demonstration Invoice — Generated by Monetra (Not a Statutory Tax Document)</span>
        <span>Invoice {invoice.invoiceNumber}</span>
      </div>
    </div>
  );
};
