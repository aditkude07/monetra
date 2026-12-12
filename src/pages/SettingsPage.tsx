import React, { useState } from 'react';
import {
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Database,
  Sun,
  Moon,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { CurrencyCode, DateFormatPreference } from '@/types/finance';

export const SettingsPage: React.FC = () => {
  const {
    db,
    theme,
    setTheme,
    persistenceMode,
    referenceDate,
    updateSettings,
    updateProfile,
    addExchangeRate,
    deleteExchangeRate,
    resetDemoData,
  } = useApp();

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const [businessName, setBusinessName] = useState(db?.settings.businessName ?? '');
  const [businessType, setBusinessType] = useState(db?.settings.businessType ?? '');
  const [businessEmail, setBusinessEmail] = useState(db?.settings.businessEmail ?? '');
  const [businessAddress, setBusinessAddress] = useState(db?.settings.businessAddress ?? '');
  const [taxId, setTaxId] = useState(db?.settings.taxId ?? '');
  const [reportingCurrency, setReportingCurrency] = useState<CurrencyCode>(
    db?.settings.reportingCurrency ?? 'INR'
  );
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>(
    db?.settings.dateFormat ?? 'DD/MM/YYYY'
  );

  const [fullName, setFullName] = useState(db?.profile.fullName ?? '');
  const [userEmail, setUserEmail] = useState(db?.profile.email ?? '');
  const [role, setRole] = useState(db?.profile.role ?? '');

  // Manual Exchange Rate Form
  const [fxFrom, setFxFrom] = useState<CurrencyCode>('USD');
  const [fxTo, setFxTo] = useState<CurrencyCode>('INR');
  const [fxRate, setFxRate] = useState('84.50');
  const [fxDate, setFxDate] = useState(referenceDate);

  if (!db) return null;

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      businessName,
      businessType,
      businessEmail,
      businessAddress,
      taxId: taxId || undefined,
      reportingCurrency,
      dateFormat,
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ fullName, email: userEmail, role });
  };

  const handleAddFx = (e: React.FormEvent) => {
    e.preventDefault();
    if (fxFrom === fxTo || Number(fxRate) <= 0) return;
    addExchangeRate({
      fromCurrency: fxFrom,
      toCurrency: fxTo,
      rate: Number(fxRate),
      effectiveDate: fxDate,
    });
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Manage business workspace defaults, manual FX rates, theme preferences, and local demo persistence.
        </p>
      </div>

      {/* Persistence Mode Banner */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Persistence Status
              </p>
              <Badge variant={persistenceMode === 'supabase' ? 'positive' : 'accent'}>
                {persistenceMode === 'supabase' ? 'Supabase Connected' : 'Local Demo Mode (IndexedDB)'}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {persistenceMode === 'supabase'
                ? 'Records are persisted to Supabase PostgreSQL with Row-Level Security.'
                : 'Records persist locally in browser IndexedDB (`monetra_db_v1`). Cloud sync activates after Supabase provisioning & approval.'}
            </p>
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={() => setResetConfirmOpen(true)}>
          <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
        </Button>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Business Profile & Currency */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Business Workspace Profile</CardTitle>
              <CardDescription>Displayed on invoices, reports, and sidebar</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveBusiness} className="space-y-3.5">
              <Input label="Business Name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required />
              <Input label="Business Type" value={businessType} onChange={(e) => setBusinessType(e.target.value)} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Billing Email" type="email" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} />
                <Input label="Tax / GSTIN" value={taxId} onChange={(e) => setTaxId(e.target.value)} />
              </div>
              <Input label="Address" value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Default Reporting Currency"
                  value={reportingCurrency}
                  onChange={(e) => setReportingCurrency(e.target.value as CurrencyCode)}
                  options={[
                    { value: 'INR', label: 'INR (₹) — Indian Rupee' },
                    { value: 'USD', label: 'USD ($) — US Dollar' },
                    { value: 'EUR', label: 'EUR (€) — Euro' },
                    { value: 'GBP', label: 'GBP (£) — British Pound' },
                  ]}
                />
                <Select
                  label="Date Format"
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
                  options={[
                    { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
                    { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
                    { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
                  ]}
                />
              </div>
              <Button type="submit" size="sm">
                <Save className="h-3.5 w-3.5" /> Save Workspace Settings
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* User Profile, Theme & Notifications */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>User Profile</CardTitle>
                <CardDescription>Active workspace operator</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Email" type="email" value={userEmail} onChange={(e) => setUserEmail(e.target.value)} required />
                  <Input label="Role" value={role} onChange={(e) => setRole(e.target.value)} />
                </div>
                <Button type="submit" size="sm" variant="secondary">
                  <Save className="h-3.5 w-3.5" /> Update Profile
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Appearance & Notifications</CardTitle>
                <CardDescription>Theme preference & alert rules</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={theme === 'dark' ? 'primary' : 'outline'}
                  onClick={() => setTheme('dark')}
                >
                  <Moon className="h-3.5 w-3.5" /> Dark Mode (Default)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={theme === 'light' ? 'primary' : 'outline'}
                  onClick={() => setTheme('light')}
                >
                  <Sun className="h-3.5 w-3.5" /> Light Mode
                </Button>
              </div>

              <div className="space-y-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-primary)]">Overdue invoice alerts</span>
                  <input
                    type="checkbox"
                    checked={db.settings.notifications.overdueInvoices}
                    onChange={(e) =>
                      updateSettings({
                        notifications: {
                          ...db.settings.notifications,
                          overdueInvoices: e.target.checked,
                        },
                      })
                    }
                    className="accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-primary)]">Budget overrun warnings</span>
                  <input
                    type="checkbox"
                    checked={db.settings.notifications.budgetWarnings}
                    onChange={(e) =>
                      updateSettings({
                        notifications: {
                          ...db.settings.notifications,
                          budgetWarnings: e.target.checked,
                        },
                      })
                    }
                    className="accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-primary)]">Upcoming subscription renewal alerts</span>
                  <input
                    type="checkbox"
                    checked={db.settings.notifications.upcomingRenewals}
                    onChange={(e) =>
                      updateSettings({
                        notifications: {
                          ...db.settings.notifications,
                          upcomingRenewals: e.target.checked,
                        },
                      })
                    }
                    className="accent-[var(--accent-primary)]"
                  />
                </label>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Manual Exchange Rates */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Manual Exchange Rates</CardTitle>
            <CardDescription>
              Historical transactions preserve their locked rate; unconverted pairs are flagged until configured here.
            </CardDescription>
          </div>
          <Badge variant="info">Manual FX Only</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddFx} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
            <Select
              label="From"
              value={fxFrom}
              onChange={(e) => setFxFrom(e.target.value as CurrencyCode)}
              options={[
                { value: 'USD', label: 'USD' },
                { value: 'EUR', label: 'EUR' },
                { value: 'GBP', label: 'GBP' },
                { value: 'INR', label: 'INR' },
              ]}
            />
            <Select
              label="To"
              value={fxTo}
              onChange={(e) => setFxTo(e.target.value as CurrencyCode)}
              options={[
                { value: 'INR', label: 'INR' },
                { value: 'USD', label: 'USD' },
                { value: 'EUR', label: 'EUR' },
                { value: 'GBP', label: 'GBP' },
              ]}
            />
            <Input
              label="Rate"
              type="number"
              step="0.0001"
              min="0.0001"
              value={fxRate}
              onChange={(e) => setFxRate(e.target.value)}
              required
            />
            <Input label="Effective Date" type="date" value={fxDate} onChange={(e) => setFxDate(e.target.value)} required />
            <Button type="submit" size="md">
              <Plus className="h-3.5 w-3.5" /> Add Rate
            </Button>
          </form>

          <div className="divide-y divide-[var(--border-subtle)] border rounded-lg border-[var(--border-subtle)] text-xs">
            {db.exchangeRates.length === 0 ? (
              <p className="p-4 text-center text-[var(--text-muted)]">
                No manual exchange rates configured. Foreign currency totals will be excluded until added.
              </p>
            ) : (
              db.exchangeRates.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-3.5 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-[var(--text-primary)]">
                      1 {r.fromCurrency} = {r.rate} {r.toCurrency}
                    </span>
                    <span className="text-[var(--text-muted)]">Effective {r.effectiveDate}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteExchangeRate(r.id)}
                    className="p-1 rounded hover:bg-[var(--negative-soft)] text-[var(--text-secondary)] hover:text-[var(--negative)] cursor-pointer"
                    aria-label={`Remove ${r.fromCurrency} to ${r.toCurrency} rate`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* External Integrations Notice */}
      <Card className="p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <ShieldAlert className="h-4 w-4 text-[var(--info)] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[var(--text-primary)]">Optional External Services</p>
          <p className="mt-0.5">
            Cloud database sync (Supabase), Gemini AI natural-language explanations (Supabase Edge Function), external email alerts, and live FX rate feeds require explicit cloud service approval and credential setup.
          </p>
        </div>
      </Card>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          void resetDemoData();
        }}
        title="Reset Demonstration Data"
        message="This will delete all custom transactions, invoices, customers, budgets, and settings stored locally in IndexedDB and restore the clean 12-month Monetra Studio dataset."
        confirmLabel="Reset Workspace"
      />
    </div>
  );
};
