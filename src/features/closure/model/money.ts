const AMOUNT = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1,234.50 for a debit, (1,234.50) for a credit. */
export function formatAmount(value: number): string {
  const abs = AMOUNT.format(Math.abs(value));
  return value < 0 ? `(${abs})` : abs;
}

/** $1,234.50 / ($1,234.50) */
export function formatMoney(value: number): string {
  const abs = AMOUNT.format(Math.abs(value));
  return value < 0 ? `($${abs})` : `$${abs}`;
}

/**
 * Reads an amount as typed: commas allowed, brackets or a leading minus
 * for a credit. Null when it is not a number.
 */
export function parseAmount(text: string): number | null {
  const t = text.trim().replaceAll(',', '').replaceAll('$', '');
  if (!t) return null;
  const bracketed = /^\((.*)\)$/.exec(t);
  const n = Number(bracketed ? bracketed[1] : t);
  if (!Number.isFinite(n)) return null;
  return Math.round((bracketed ? -n : n) * 100) / 100;
}
