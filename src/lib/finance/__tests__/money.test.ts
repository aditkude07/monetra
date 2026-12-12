import { describe, expect, it } from 'vitest';
import {
  addMinor,
  calculatePercent,
  calculatePercentChange,
  formatCurrency,
  fromMinorUnits,
  multiplyMinor,
  subMinor,
  sumMinor,
  toMinorUnits,
} from '../money';
import { convertAmountMinor, convertTransactionMinor } from '../currency';
import type { ExchangeRate } from '@/types/finance';

describe('money arithmetic in integer minor units', () => {
  it('avoids floating point drift on classic 0.1 + 0.2', () => {
    const a = toMinorUnits(0.1);
    const b = toMinorUnits(0.2);
    expect(a).toBe(10);
    expect(b).toBe(20);
    expect(addMinor(a, b)).toBe(30);
    expect(fromMinorUnits(addMinor(a, b))).toBe(0.3);
  });

  it('handles subtraction, summation, and multiplication cleanly', () => {
    expect(subMinor(50000, 12345)).toBe(37655);
    expect(sumMinor([100, 250, 350])).toBe(700);
    expect(multiplyMinor(10000, 0.18)).toBe(1800);
  });

  it('prevents division-by-zero in percentage helpers', () => {
    expect(calculatePercent(500, 0)).toBeNull();
    expect(calculatePercentChange(1000, 0)).toBeNull();
    expect(calculatePercent(250, 1000)).toBe(25);
    expect(calculatePercentChange(1500, 1000)).toBe(50);
  });

  it('formats INR using Indian numbering system and compact L/Cr units', () => {
    expect(formatCurrency(12450000, 'INR')).toBe('₹1,24,500.00');
    expect(formatCurrency(42000000, 'INR', { compact: true })).toBe('₹4.20 L');
    expect(formatCurrency(1500000000, 'INR', { compact: true })).toBe('₹1.50 Cr');
    expect(formatCurrency(125050, 'USD')).toBe('$1,250.50');
  });
});

describe('multi-currency conversion rules', () => {
  const rates: ExchangeRate[] = [
    { id: 'r1', fromCurrency: 'USD', toCurrency: 'INR', rate: 84.5, effectiveDate: '2026-12-01' },
  ];

  it('returns missing_rate when manual rate is not configured instead of inventing rates', () => {
    const res = convertAmountMinor(10000, 'EUR', 'INR', rates);
    expect(res.ok).toBe(false);
    expect(res.source).toBe('missing_rate');
    expect(res.missingPair).toBe('EUR->INR');
  });

  it('preserves locked historical conversion rate even if manual rate changes', () => {
    const newRates: ExchangeRate[] = [
      { id: 'r2', fromCurrency: 'USD', toCurrency: 'INR', rate: 90.0, effectiveDate: '2026-12-10' },
    ];
    const res = convertTransactionMinor(
      {
        amountMinor: 100_00, // $100.00
        currency: 'USD',
        date: '2026-06-15',
        appliedExchangeRate: 83.25,
        convertedCurrency: 'INR',
        convertedAmountMinor: 8325_00,
      },
      'INR',
      newRates
    );
    expect(res.ok).toBe(true);
    expect(res.source).toBe('locked');
    expect(res.amountMinor).toBe(8325_00);
  });
});
