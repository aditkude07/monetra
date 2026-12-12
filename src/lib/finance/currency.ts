import type { CurrencyCode, ExchangeRate, Transaction } from '@/types/finance';
import { multiplyMinor } from './money';

export interface ConversionResult {
  ok: boolean;
  amountMinor: number;
  appliedRate: number;
  source: 'identity' | 'locked' | 'manual_table' | 'missing_rate';
  missingPair?: string;
}

/**
 * Finds the most recent manual exchange rate on or before `asOfDate` (or latest available).
 * Supports direct pairs or inverse pairs (1 / rate) if only the reverse pair was entered.
 */
export function findManualExchangeRate(
  from: CurrencyCode,
  to: CurrencyCode,
  rates: readonly ExchangeRate[],
  asOfDate?: string
): number | null {
  if (from === to) return 1;

  const direct = rates
    .filter((r) => r.fromCurrency === from && r.toCurrency === to)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  if (direct.length > 0) {
    const dated = asOfDate
      ? direct.find((r) => r.effectiveDate <= asOfDate) ?? direct[0]
      : direct[0];
    return dated.rate;
  }

  const inverse = rates
    .filter((r) => r.fromCurrency === to && r.toCurrency === from)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  if (inverse.length > 0) {
    const dated = asOfDate
      ? inverse.find((r) => r.effectiveDate <= asOfDate) ?? inverse[0]
      : inverse[0];
    if (dated.rate > 0) {
      return Number((1 / dated.rate).toFixed(6));
    }
  }

  return null;
}

/**
 * Converts an arbitrary amount in `fromCurrency` to `targetCurrency`.
 * Never invents exchange rates; returns `ok: false` if no manual rate is configured.
 */
export function convertAmountMinor(
  amountMinor: number,
  fromCurrency: CurrencyCode,
  targetCurrency: CurrencyCode,
  rates: readonly ExchangeRate[],
  asOfDate?: string
): ConversionResult {
  if (fromCurrency === targetCurrency) {
    return { ok: true, amountMinor: Math.round(amountMinor), appliedRate: 1, source: 'identity' };
  }

  const rate = findManualExchangeRate(fromCurrency, targetCurrency, rates, asOfDate);
  if (rate === null) {
    return {
      ok: false,
      amountMinor: 0,
      appliedRate: 0,
      source: 'missing_rate',
      missingPair: `${fromCurrency}->${targetCurrency}`,
    };
  }

  return {
    ok: true,
    amountMinor: multiplyMinor(amountMinor, rate),
    appliedRate: rate,
    source: 'manual_table',
  };
}

/**
 * Converts a transaction amount to the business reporting currency.
 * Rule: If the transaction already locked a converted amount in `targetCurrency`
 * (or an explicit `appliedExchangeRate` to `targetCurrency`), preserve that historical value
 * so changing display currency or current rates never mutates historical records.
 */
export function convertTransactionMinor(
  tx: Pick<
    Transaction,
    | 'amountMinor'
    | 'currency'
    | 'date'
    | 'appliedExchangeRate'
    | 'convertedCurrency'
    | 'convertedAmountMinor'
  >,
  targetCurrency: CurrencyCode,
  rates: readonly ExchangeRate[]
): ConversionResult {
  if (tx.currency === targetCurrency) {
    return {
      ok: true,
      amountMinor: Math.round(tx.amountMinor),
      appliedRate: 1,
      source: 'identity',
    };
  }

  if (
    tx.convertedCurrency === targetCurrency &&
    typeof tx.convertedAmountMinor === 'number' &&
    Number.isFinite(tx.convertedAmountMinor)
  ) {
    return {
      ok: true,
      amountMinor: Math.round(tx.convertedAmountMinor),
      appliedRate: tx.appliedExchangeRate ?? 1,
      source: 'locked',
    };
  }

  if (
    typeof tx.appliedExchangeRate === 'number' &&
    tx.appliedExchangeRate > 0 &&
    (!tx.convertedCurrency || tx.convertedCurrency === targetCurrency)
  ) {
    return {
      ok: true,
      amountMinor: multiplyMinor(tx.amountMinor, tx.appliedExchangeRate),
      appliedRate: tx.appliedExchangeRate,
      source: 'locked',
    };
  }

  return convertAmountMinor(tx.amountMinor, tx.currency, targetCurrency, rates, tx.date);
}
