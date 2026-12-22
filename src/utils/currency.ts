/**
 * Formats a PKR amount cleanly as "Rs 1,250" or "Rs 1,250.50" when fractional.
 */
export function formatPKR(amount: number, options?: {showSign?: boolean; omitSymbol?: boolean}): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const hasDecimals = Math.abs(abs - Math.round(abs)) > 0.001;
  const formatted = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(abs);

  const prefix = options?.omitSymbol ? '' : 'Rs ';
  if (options?.showSign) {
    if (safe > 0) return `+${prefix}${formatted}`;
    if (safe < 0) return `-${prefix}${formatted}`;
    return `${prefix}0`;
  }
  return safe < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

/** Compact currency formatting for tight mobile calendar cells (e.g. 1.2k, 2.5m) */
export function formatCompactPKR(amount: number): string {
  const abs = Math.abs(Number.isFinite(amount) ? amount : 0);
  if (abs === 0) return '';
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}m`;
  }
  if (abs >= 1_000) {
    const v = abs / 1_000;
    return `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}k`;
  }
  return String(Math.round(abs));
}

export function roundMoney(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}
