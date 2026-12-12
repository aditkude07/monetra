import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Users,
  Pencil,
  Archive,
  RotateCcw,
  Mail,
  Phone,
  Building2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { computeInvoiceSummary } from '@/lib/finance/calculations';
import { addMinor, formatCurrency, formatDisplayDate } from '@/lib/finance/money';
import type { CurrencyCode, Customer } from '@/types/finance';

export const CustomersPage: React.FC = () => {
  const { db, referenceDate, addCustomer, updateCustomer, toggleArchiveCustomer } = useApp();
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('cust-1');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [taxId, setTaxId] = useState('');
  const [custCurrency, setCustCurrency] = useState<CurrencyCode>('INR');
  const [notes, setNotes] = useState('');

  const datePref = db?.settings.dateFormat ?? 'DD/MM/YYYY';

  const customerSummaries = useMemo(() => {
    if (!db) return [];
    const q = search.trim().toLowerCase();

    return db.customers
      .filter((c) => {
        if (!showArchived && c.isArchived) return false;
        if (!q) return true;
        return (
          c.company.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const custInvoices = db.invoices.filter((i) => i.customerId === c.id);
        let billedMinor = 0;
        let paidMinor = 0;
        let outstandingMinor = 0;

        for (const inv of custInvoices) {
          const s = computeInvoiceSummary(inv, referenceDate);
          if (s.status === 'cancelled' || s.status === 'draft') continue;
          billedMinor = addMinor(billedMinor, s.totalMinor);
          paidMinor = addMinor(paidMinor, s.paidMinor);
          outstandingMinor = addMinor(outstandingMinor, s.outstandingMinor);
        }

        return {
          customer: c,
          invoiceCount: custInvoices.length,
          billedMinor,
          paidMinor,
          outstandingMinor,
          invoices: custInvoices,
        };
      });
  }, [db, search, showArchived, referenceDate]);

  if (!db) return null;

  const selectedSummary =
    customerSummaries.find((s) => s.customer.id === selectedId) ?? customerSummaries[0];

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setAddress('');
    setTaxId('');
    setCustCurrency(db.settings.reportingCurrency);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setCompany(c.company);
    setEmail(c.email);
    setPhone(c.phone ?? '');
    setAddress(c.billingAddress ?? '');
    setTaxId(c.gstOrTaxId ?? '');
    setCustCurrency(c.currency);
    setNotes(c.notes ?? '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !company.trim() || !email.trim()) return;
    if (editing) {
      updateCustomer(editing.id, {
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        billingAddress: address.trim() || undefined,
        gstOrTaxId: taxId.trim() || undefined,
        currency: custCurrency,
        notes: notes.trim() || undefined,
      });
    } else {
      const created = addCustomer({
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        billingAddress: address.trim() || undefined,
        gstOrTaxId: taxId.trim() || undefined,
        currency: custCurrency,
        notes: notes.trim() || undefined,
      });
      setSelectedId(created.id);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Customers
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Billed, collected, and outstanding balances calculated dynamically from customer invoices.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" /> Add Customer
        </Button>
      </div>

      {/* Filter Bar */}
      <Card className="p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact name, or email..."
            className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="accent-[var(--accent-primary)]"
          />
          Show archived customers
        </label>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Customer Directory Table */}
        <Card className="lg:col-span-7 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Company & Contact</th>
                  <th className="py-3 px-4 text-right">Billed</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {customerSummaries.map((item) => {
                  const isSel = item.customer.id === selectedSummary?.customer.id;
                  return (
                    <tr
                      key={item.customer.id}
                      onClick={() => setSelectedId(item.customer.id)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-[var(--accent-soft)]/50' : 'hover:bg-[var(--bg-hover)]/60'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {item.customer.company}
                          </span>
                          {item.customer.isArchived && <Badge variant="neutral">Archived</Badge>}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {item.customer.name} · {item.customer.email}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(item.billedMinor, item.customer.currency)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">
                        {item.outstandingMinor > 0 ? (
                          <span className="text-[var(--warning)]">
                            {formatCurrency(item.outstandingMinor, item.customer.currency)}
                          </span>
                        ) : (
                          <span className="text-[var(--positive)]">Settled</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item.customer)}
                            className="p-1.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                            aria-label={`Edit ${item.customer.company}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleArchiveCustomer(item.customer.id)}
                            className="p-1.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                            aria-label={
                              item.customer.isArchived
                                ? `Restore ${item.customer.company}`
                                : `Archive ${item.customer.company}`
                            }
                          >
                            {item.customer.isArchived ? (
                              <RotateCcw className="h-3.5 w-3.5" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Customer Detail Drawer */}
        <Card className="lg:col-span-5">
          {selectedSummary ? (
            <>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-[var(--accent-primary)]" />
                    {selectedSummary.customer.company}
                  </CardTitle>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {selectedSummary.customer.name}
                  </p>
                </div>
                <Badge variant="accent">{selectedSummary.customer.currency}</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 space-y-1.5 text-xs">
                  <p className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {selectedSummary.customer.email}
                  </p>
                  {selectedSummary.customer.phone && (
                    <p className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {selectedSummary.customer.phone}
                    </p>
                  )}
                  {selectedSummary.customer.billingAddress && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {selectedSummary.customer.billingAddress}
                    </p>
                  )}
                  {selectedSummary.customer.gstOrTaxId && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Tax / GSTIN: {selectedSummary.customer.gstOrTaxId}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                    <p className="text-[11px] text-[var(--text-muted)]">Total Billed</p>
                    <p className="mt-1 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(selectedSummary.billedMinor, selectedSummary.customer.currency)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                    <p className="text-[11px] text-[var(--text-muted)]">Collected</p>
                    <p className="mt-1 text-xs font-semibold tabular-nums text-[var(--positive)]">
                      {formatCurrency(selectedSummary.paidMinor, selectedSummary.customer.currency)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                    <p className="text-[11px] text-[var(--text-muted)]">Outstanding</p>
                    <p className="mt-1 text-xs font-semibold tabular-nums text-[var(--warning)]">
                      {formatCurrency(
                        selectedSummary.outstandingMinor,
                        selectedSummary.customer.currency
                      )}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)] mb-2">
                    Associated Invoices ({selectedSummary.invoices.length})
                  </p>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {selectedSummary.invoices.map((inv) => {
                      const s = computeInvoiceSummary(inv, referenceDate);
                      return (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium text-[var(--text-primary)]">
                              {inv.invoiceNumber}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Due {formatDisplayDate(inv.dueDate, datePref)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold tabular-nums text-[var(--text-primary)]">
                              {formatCurrency(s.totalMinor, inv.currency)}
                            </p>
                            <Badge
                              variant={
                                s.status === 'paid'
                                  ? 'positive'
                                  : s.status === 'overdue'
                                  ? 'negative'
                                  : s.status === 'partially_paid'
                                  ? 'warning'
                                  : 'neutral'
                              }
                            >
                              {s.status.replace('_', ' ')}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="py-12 text-center text-xs text-[var(--text-secondary)]">
              <Users className="h-6 w-6 mx-auto mb-2 opacity-60" />
              Select a customer to view billing history.
            </CardContent>
          )}
        </Card>
      </div>

      {/* Create/Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Customer' : 'New Customer'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="customer-form">
              {editing ? 'Save Changes' : 'Create Customer'}
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Company Name" value={company} onChange={(e) => setCompany(e.target.value)} required />
            <Input label="Primary Contact" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Billing Currency"
              value={custCurrency}
              onChange={(e) => setCustCurrency(e.target.value as CurrencyCode)}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'USD', label: 'USD ($)' },
                { value: 'EUR', label: 'EUR (€)' },
                { value: 'GBP', label: 'GBP (£)' },
              ]}
            />
            <Input label="GSTIN / Tax ID" value={taxId} onChange={(e) => setTaxId(e.target.value)} />
          </div>
          <Input label="Billing Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </form>
      </Modal>
    </div>
  );
};
