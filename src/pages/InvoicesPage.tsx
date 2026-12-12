import React, { useMemo, useState } from 'react';
import {
  Plus,
  Eye,
  CreditCard,
  Printer,
  Trash2,
  XCircle,
  Send,
  FileText,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { computeInvoiceSummary } from '@/lib/finance/calculations';
import { formatCurrency, formatDisplayDate, fromMinorUnits } from '@/lib/finance/money';
import type { CurrencyCode, Invoice, InvoiceStatus } from '@/types/finance';
import { InvoiceDocument } from '@/components/invoices/InvoiceDocument';

interface LineItemDraft {
  id: string;
  description: string;
  quantity: number;
  unitPriceMajor: number;
}

const STATUS_BADGE: Record<InvoiceStatus, 'neutral' | 'positive' | 'negative' | 'warning' | 'info'> = {
  draft: 'neutral',
  unpaid: 'info',
  partially_paid: 'warning',
  paid: 'positive',
  overdue: 'negative',
  cancelled: 'neutral',
};

export const InvoicesPage: React.FC = () => {
  const {
    db,
    referenceDate,
    addInvoice,
    recordInvoicePayment,
    cancelInvoice,
    finalizeInvoice,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);

  // Builder state
  const [invNumber, setInvNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [issueDate, setIssueDate] = useState(referenceDate);
  const [dueDate, setDueDate] = useState('2026-12-27');
  const [invCurrency, setInvCurrency] = useState<CurrencyCode>('INR');
  const [discountMajor, setDiscountMajor] = useState(0);
  const [taxRatePercent, setTaxRatePercent] = useState(18);
  const [notes, setNotes] = useState('Thank you for partnering with Monetra Studio.');
  const [isDraft, setIsDraft] = useState(false);
  const [lineItems, setLineItems] = useState<LineItemDraft[]>([
    { id: 'li-new-1', description: '', quantity: 1, unitPriceMajor: 0 },
  ]);

  // Payment modal state
  const [payDate, setPayDate] = useState(referenceDate);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('acc-hdfc');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const enrichedInvoices = useMemo(() => {
    if (!db) return [];
    return db.invoices
      .map((inv) => ({
        invoice: inv,
        summary: computeInvoiceSummary(inv, referenceDate),
        customer: db.customers.find((c) => c.id === inv.customerId),
      }))
      .filter((row) => statusFilter === 'all' || row.summary.status === statusFilter);
  }, [db, referenceDate, statusFilter]);

  if (!db) return null;

  const openBuilder = () => {
    const nextSeq = db.invoices.length + 1;
    setInvNumber(`INV-2026-${String(nextSeq).padStart(3, '0')}`);
    setCustomerId(db.customers.find((c) => !c.isArchived)?.id ?? '');
    setIssueDate(referenceDate);
    setDueDate('2026-12-27');
    setInvCurrency(db.settings.reportingCurrency);
    setDiscountMajor(0);
    setTaxRatePercent(18);
    setNotes('Thank you for partnering with Monetra Studio.');
    setIsDraft(false);
    setLineItems([{ id: `li-${Date.now()}`, description: '', quantity: 1, unitPriceMajor: 0 }]);
    setBuilderOpen(true);
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = lineItems.filter((l) => l.description.trim() && l.quantity > 0);
    if (!invNumber.trim() || !customerId || validItems.length === 0) return;

    addInvoice({
      invoiceNumber: invNumber,
      customerId,
      issueDate,
      dueDate,
      currency: invCurrency,
      lineItems: validItems,
      discountMajor: Math.max(0, Number(discountMajor) || 0),
      taxRatePercent: Math.max(0, Math.min(100, Number(taxRatePercent) || 0)),
      notes,
      isDraft,
    });
    setBuilderOpen(false);
  };

  const openPaymentModal = (inv: Invoice) => {
    const s = computeInvoiceSummary(inv, referenceDate);
    setPaymentTarget(inv);
    setPayDate(referenceDate);
    setPayAmount(fromMinorUnits(s.outstandingMinor).toFixed(2));
    const preferredAcc =
      db.accounts.find((a) => !a.isArchived && a.currency === inv.currency)?.id ??
      db.accounts.find((a) => !a.isArchived)?.id ??
      'acc-hdfc';
    setPayAccountId(preferredAcc);
    setPayRef(`PAY-${inv.invoiceNumber}-${inv.payments.length + 1}`);
    setPayNotes('');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const ok = recordInvoicePayment(paymentTarget.id, {
      date: payDate,
      amountMajor: Number(payAmount),
      accountId: payAccountId,
      reference: payRef,
      notes: payNotes,
    });
    if (ok) {
      setPaymentTarget(null);
    }
  };

  // Live builder preview subtotal
  const draftSubtotal = lineItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPriceMajor) || 0),
    0
  );
  const draftTaxable = Math.max(0, draftSubtotal - (Number(discountMajor) || 0));
  const draftTax = draftTaxable * ((Number(taxRatePercent) || 0) / 100);
  const draftTotal = draftTaxable + draftTax;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Invoices
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Create itemized invoices, record full or partial payments without double-counting, and print client-ready PDFs.
          </p>
        </div>
        <Button size="sm" onClick={openBuilder}>
          <Plus className="h-3.5 w-3.5" /> Create Invoice
        </Button>
      </div>

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          ['all', 'overdue', 'unpaid', 'partially_paid', 'paid', 'draft', 'cancelled'] as const
        ).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === st
                ? 'bg-[var(--accent-primary)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {st === 'all' ? 'All Invoices' : st.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </button>
        ))}
      </div>

      {/* Invoices Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Issue / Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Outstanding</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {enrichedInvoices.map(({ invoice, summary, customer }) => (
                <tr key={invoice.id} className="hover:bg-[var(--bg-hover)]/60">
                  <td className="py-3 px-4 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      {invoice.invoiceNumber}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[var(--text-primary)]">{customer?.company ?? 'Client'}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{customer?.name}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                    <div>{formatDisplayDate(invoice.issueDate, datePref)}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Due {formatDisplayDate(invoice.dueDate, datePref)}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <Badge variant={STATUS_BADGE[summary.status]}>
                      {summary.status.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium text-[var(--text-primary)]">
                    {formatCurrency(summary.totalMinor, invoice.currency)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold">
                    {summary.outstandingMinor > 0 && !invoice.isCancelled ? (
                      <span className="text-[var(--warning)]">
                        {formatCurrency(summary.outstandingMinor, invoice.currency)}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setPreviewInvoice(invoice)}
                        title="Preview & Print"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {invoice.isDraft && !invoice.isCancelled && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => finalizeInvoice(invoice.id)}
                        >
                          <Send className="h-3 w-3" /> Issue
                        </Button>
                      )}
                      {!invoice.isDraft && !invoice.isCancelled && summary.outstandingMinor > 0 && (
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => openPaymentModal(invoice)}
                        >
                          <CreditCard className="h-3 w-3" /> Record Payment
                        </Button>
                      )}
                      {!invoice.isCancelled && summary.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(invoice)}
                          aria-label={`Cancel ${invoice.invoiceNumber}`}
                          className="p-1.5 rounded hover:bg-[var(--negative-soft)] text-[var(--text-secondary)] hover:text-[var(--negative)] cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Invoice Builder Modal */}
      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title="Create Invoice"
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setBuilderOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invoice-builder-form">
              {isDraft ? 'Save Draft' : 'Issue Invoice'}
            </Button>
          </>
        }
      >
        <form id="invoice-builder-form" onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input label="Invoice Number" value={invNumber} onChange={(e) => setInvNumber(e.target.value)} required />
            <Select
              label="Customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              options={db.customers
                .filter((c) => !c.isArchived)
                .map((c) => ({ value: c.id, label: c.company }))}
            />
            <Input label="Issue Date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
            <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Currency"
              value={invCurrency}
              onChange={(e) => setInvCurrency(e.target.value as CurrencyCode)}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'USD', label: 'USD ($)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
              ]}
            />
            <Input
              label="Discount"
              type="number"
              min="0"
              step="0.01"
              value={discountMajor}
              onChange={(e) => setDiscountMajor(Number(e.target.value))}
            />
            <Input
              label="Tax Rate (%)"
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={taxRatePercent}
              onChange={(e) => setTaxRatePercent(Number(e.target.value))}
            />
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">Line Items</span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    { id: `li-${Date.now()}`, description: '', quantity: 1, unitPriceMajor: 0 },
                  ])
                }
              >
                <Plus className="h-3 w-3" /> Add Item
              </Button>
            </div>
            {lineItems.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <Input
                    label={idx === 0 ? 'Description' : undefined}
                    placeholder="Service or milestone description"
                    value={item.description}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((l) => (l.id === item.id ? { ...l, description: e.target.value } : l))
                      )
                    }
                    required
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label={idx === 0 ? 'Qty' : undefined}
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={item.quantity}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((l) =>
                          l.id === item.id ? { ...l, quantity: Number(e.target.value) } : l
                        )
                      )
                    }
                    required
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label={idx === 0 ? 'Unit Price' : undefined}
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPriceMajor}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((l) =>
                          l.id === item.id ? { ...l, unitPriceMajor: Number(e.target.value) } : l
                        )
                      )
                    }
                    required
                  />
                </div>
                <div className="col-span-1 pb-1">
                  {lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLineItems((prev) => prev.filter((l) => l.id !== item.id))}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={isDraft}
                onChange={(e) => setIsDraft(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              Save as Draft (won&apos;t appear as receivable until issued)
            </label>
            <div className="text-right space-y-0.5 tabular-nums">
              <p className="text-[var(--text-secondary)]">
                Subtotal: {formatCurrency(Math.round(draftSubtotal * 100), invCurrency)} · Tax:{' '}
                {formatCurrency(Math.round(draftTax * 100), invCurrency)}
              </p>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Invoice Total: {formatCurrency(Math.round(draftTotal * 100), invCurrency)}
              </p>
            </div>
          </div>

          <Textarea label="Payment Instructions / Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={paymentTarget !== null}
        onClose={() => setPaymentTarget(null)}
        title={`Record Payment — ${paymentTarget?.invoiceNumber ?? ''}`}
        description="Creates a linked income ledger transaction automatically without double-counting."
        footer={
          <>
            <Button variant="outline" onClick={() => setPaymentTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="record-payment-form">
              Confirm Payment
            </Button>
          </>
        }
      >
        <form id="record-payment-form" onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={`Amount (${paymentTarget?.currency ?? 'INR'})`}
              type="number"
              step="0.01"
              min="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
            <Input label="Payment Date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Deposit Account"
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              options={db.accounts
                .filter((a) => !a.isArchived)
                .map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` }))}
            />
            <Input
              label="Unique Payment Reference"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              hint="Prevents accidental duplicate settlements"
              required
            />
          </div>
          <Textarea label="Notes" rows={2} value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
        </form>
      </Modal>

      {/* Print-Friendly White Invoice Preview Modal */}
      <Modal
        open={previewInvoice !== null}
        onClose={() => setPreviewInvoice(null)}
        title={`Invoice Document — ${previewInvoice?.invoiceNumber ?? ''}`}
        description="Always rendered on white paper for crisp PDF export & printing."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setPreviewInvoice(null)}>
              Close
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </Button>
          </>
        }
      >
        {previewInvoice && (
          <InvoiceDocument
            invoice={previewInvoice}
            customer={db.customers.find((c) => c.id === previewInvoice.customerId)}
            settings={db.settings}
            dateFormat={datePref}
            referenceDate={referenceDate}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancelInvoice(cancelTarget.id);
        }}
        title="Cancel Invoice"
        message={`Cancel ${cancelTarget?.invoiceNumber ?? ''}? Cancelled invoices are excluded from outstanding receivables.`}
        confirmLabel="Cancel Invoice"
      />
    </div>
  );
};
