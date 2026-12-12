import type { CurrencyCode, DateFormatPreference } from '@/types/finance';

/**
 * All Phase 1 supported currencies use 2 decimal places (100 minor units per major unit).
 * Integer minor units prevent binary floating-point drift (e.g., 0.1 + 0.2 !== 0.3).
 */
export const MINOR_UNIT_FACTOR = 100;

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; locale: string; name: string }
> = {
  INR: { symbol: '₹', locale: 'en-IN', name: 'Indian Rupee' },
  USD: { symbol: '$', locale: 'en-US', name: 'US Dollar' },
  EUR: { symbol: '€', locale: 'en-IE', name: 'Euro' },
  GBP: { symbol: '£', locale: 'en-GB', name: 'British Pound' },
};

export const MAX_SAFE_MAJOR_AMOUNT = Math.floor(Number.MAX_SAFE_INTEGER / MINOR_UNIT_FACTOR);

/**
 * Converts a major-unit decimal value (e.g., 1250.75) to integer minor units (125075)
 * using deterministic half-up rounding and safe-integer overflow protection.
 */
export function toMinorUnits(majorAmount: number): number {
  if (!Number.isFinite(majorAmount)) {
    throw new Error('Monetary amount must be a finite number');
  }
  if (Math.abs(majorAmount) > MAX_SAFE_MAJOR_AMOUNT) {
    throw new Error('Monetary amount exceeds JavaScript safe integer bounds');
  }
  const sign = majorAmount < 0 ? -1 : 1;
  const minor = sign * Math.round((Math.abs(majorAmount) + Number.EPSILON) * MINOR_UNIT_FACTOR);
  if (!Number.isSafeInteger(minor)) {
    throw new Error('Resulting minor units exceed safe integer bounds');
  }
  return minor;
}

/**
 * Converts integer minor units to major units for chart axes or input field defaults.
 */
export function fromMinorUnits(minorUnits: number): number {
  return Math.round(minorUnits) / MINOR_UNIT_FACTOR;
}

export function addMinor(a: number, b: number): number {
  return Math.round(a) + Math.round(b);
}

export function subMinor(a: number, b: number): number {
  return Math.round(a) - Math.round(b);
}

export function sumMinor(values: readonly number[]): number {
  let total = 0;
  for (const v of values) {
    total += Math.round(v);
  }
  return total;
}

/**
 * Multiplies integer minor units by a positive decimal multiplier (e.g., exchange rate or tax factor)
 * and rounds deterministically to the nearest integer minor unit.
 */
export function multiplyMinor(minorUnits: number, factor: number): number {
  if (!Number.isFinite(factor)) {
    throw new Error('Multiplier must be finite');
  }
  return Math.round(Math.round(minorUnits) * factor);
}

/**
 * Safe percentage calculation returning null when denominator is zero or invalid.
 * Avoids division-by-zero errors across KPI deltas, margins, and budget utilization.
 */
export function calculatePercent(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return null;
  }
  return Number(((numerator / denominator) * 100).toFixed(1));
}

export function calculatePercentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

export interface FormatCurrencyOptions {
  compact?: boolean;
  showSign?: boolean;
  decimals?: number;
}

/**
 * Locale-aware currency formatter.
 * INR uses the Indian numbering system (en-IN: 1,24,500.00 and compact L / Cr).
 */
export function formatCurrency(
  minorUnits: number,
  currency: CurrencyCode = 'INR',
  options: FormatCurrencyOptions = {}
): string {
  const { compact = false, showSign = false, decimals = 2 } = options;
  const meta = CURRENCY_META[currency];
  const major = fromMinorUnits(minorUnits);
  const absMajor = Math.abs(major);
  const sign = major < 0 ? '-' : showSign && major > 0 ? '+' : '';

  if (compact) {
    if (currency === 'INR') {
      if (absMajor >= 10_000_000) {
        return `${sign}${meta.symbol}${(absMajor / 10_000_000).toFixed(2)} Cr`;
      }
      if (absMajor >= 100_000) {
        return `${sign}${meta.symbol}${(absMajor / 100_000).toFixed(2)} L`;
      }
      if (absMajor >= 1_000) {
        return `${sign}${meta.symbol}${(absMajor / 1_000).toFixed(1)}K`;
      }
    } else {
      if (absMajor >= 1_000_000) {
        return `${sign}${meta.symbol}${(absMajor / 1_000_000).toFixed(2)}M`;
      }
      if (absMajor >= 1_000) {
        return `${sign}${meta.symbol}${(absMajor / 1_000).toFixed(1)}K`;
      }
    }
  }

  const formatted = new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absMajor);

  return `${sign}${formatted}`;
}

export function formatDisplayDate(
  isoDate: string,
  preference: DateFormatPreference = 'DD/MM/YYYY'
): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  if (preference === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (preference === 'YYYY-MM-DD') return isoDate;
  return `${d}/${m}/${y}`;
}
