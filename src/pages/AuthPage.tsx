import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Lock, Database, Sparkles } from 'lucide-react';
import { MonetraLogo } from '@/components/brand/MonetraLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';

export const AuthPage: React.FC = () => {
  const {
    signInDemo,
    signInCloud,
    signUpCloud,
    sendPasswordReset,
    isCloudConfigured,
    persistenceMode,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('adit@monetrastudio.in');
  const [name, setName] = useState('Adit Kude');
  const [password, setPassword] = useState('demo-workspace-pass');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCloudConfigured) {
      signInDemo(email, mode === 'register' ? name : undefined);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        setMode('login');
      } else if (mode === 'register') {
        await signUpCloud(email, password, name);
      } else {
        await signInCloud(email, password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-12">
        <MonetraLogo size="lg" showTagline />

        <div className="max-w-md space-y-6">
          <Badge variant="accent">Business Finance & Analytics</Badge>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
            Financial clarity for modern studios, agencies, and startups.
          </h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Track multi-currency cash balances, manage client invoicing with partial payment tracking, monitor category budgets, and forecast cash flow from a single ledger.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Deterministic Integer-Minor Arithmetic
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  All balances, invoices, and FX conversions eliminate floating-point rounding drift.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <Database className="h-5 w-5 text-[var(--info)] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {isCloudConfigured
                    ? 'Dual-Mode: Cloud Auth + Isolated Local Demo'
                    : 'Persistent Local Demo Mode (IndexedDB)'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Explore Monetra immediately with 12 months of synthetic Monetra Studio financial records—zero real credentials needed.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Monetra · {persistenceMode === 'supabase' ? 'Supabase Cloud Auth' : 'Local Demo Authentication (Not production cloud auth until Supabase is connected)'}
        </p>
      </div>

      {/* Right Sign-In & Explore Demo Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden">
            <MonetraLogo size="md" showTagline />
          </div>

          {/* Public Portfolio Instant Demo Entry */}
          <div className="rounded-2xl border border-[var(--accent-primary)]/35 bg-[var(--accent-soft)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)]">
                <Sparkles className="h-3.5 w-3.5" />
                Public Portfolio Demonstration
              </span>
              <Badge variant="accent">Synthetic Data</Badge>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Explore the full Monetra Studio workspace in isolated browser storage (IndexedDB). Your changes stay private to your browser.
            </p>
            <Button
              type="button"
              className="w-full"
              size="lg"
              onClick={() => signInDemo()}
            >
              Explore Demo
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 sm:p-7 shadow-[var(--shadow-card)] space-y-5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  {mode === 'login'
                    ? isCloudConfigured
                      ? 'Cloud Sign In'
                      : 'Sign in with Demo Profile'
                    : mode === 'register'
                    ? isCloudConfigured
                      ? 'Create Cloud Account'
                      : 'Create Local Demo Profile'
                    : 'Reset Cloud Password'}
                </h2>
                <Badge variant={isCloudConfigured ? 'positive' : 'warning'}>
                  {isCloudConfigured ? 'Cloud Ready' : 'Local Demo'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {isCloudConfigured
                  ? 'Authenticate via Supabase to access your isolated cloud workspace.'
                  : 'Local demo mode stores records strictly in your browser.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <Input
                  label="Full Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              )}
              <Input
                label="Work Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {mode !== 'reset' && (
                <Input
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  hint={
                    isCloudConfigured
                      ? 'Secured via Supabase Authentication'
                      : 'Local demo session — no credentials are transmitted externally.'
                  }
                  required
                />
              )}

              <Button type="submit" variant="secondary" className="w-full" size="md" loading={submitting}>
                {mode === 'login'
                  ? isCloudConfigured
                    ? 'Sign In to Cloud'
                    : 'Enter Local Workspace'
                  : mode === 'register'
                  ? isCloudConfigured
                    ? 'Register Account'
                    : 'Create Local Profile'
                  : 'Send Password Reset Email'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {mode === 'login' ? 'Need an account?' : 'Already have an account?'}
              </span>
              <div className="flex items-center gap-3">
                {isCloudConfigured && mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setMode('reset')}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
                  className="font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  {mode === 'login' ? 'Register' : 'Sign in instead'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
