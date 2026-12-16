import type { TbLine } from './actions';
import { parseAmount } from './money';
import type { Account, Reconciliation } from './types';

export interface TbParse {
  lines: TbLine[];
  errors: string[];
}

/**
 * Reads a trial balance: a header row naming an account column and either
 * a balance column or debit and credit columns. Credits are negative.
 */
export function parseTrialBalance(rows: readonly (readonly string[])[]): TbParse {
  const headerAt = rows.findIndex((r) => r.some((c) => /account|acct/i.test(c)));
  if (headerAt < 0) return { lines: [], errors: ['No header row with an Account column.'] };
  const header = (rows[headerAt] ?? []).map((h) => h.toLowerCase());
  const acct = header.findIndex((h) => /^(gl )?(account|acct)( ?(#|no\.?|number))?$/.test(h) || h === 'account #');
  const accountCol = acct >= 0 ? acct : header.findIndex((h) => /account|acct/.test(h));
  const bal = header.findIndex((h) => /balance|amount|net/.test(h));
  const dr = header.findIndex((h) => /^debit|^dr\b/.test(h));
  const cr = header.findIndex((h) => /^credit|^cr\b/.test(h));
  if (bal < 0 && (dr < 0 || cr < 0)) return { lines: [], errors: ['Need a Balance column, or Debit and Credit columns.'] };
  const lines: TbLine[] = [];
  const errors: string[] = [];
  rows.slice(headerAt + 1).forEach((r, i) => {
    const account = (r[accountCol] ?? '').trim().split(/[\s-]/)[0] ?? '';
    if (!account || /total/i.test(r.join(' '))) return;
    const amount = bal >= 0 ? parseAmount(r[bal] ?? '') : (parseAmount(r[dr] ?? '') ?? 0) - (parseAmount(r[cr] ?? '') ?? 0);
    if (amount === null) errors.push(`Row ${headerAt + i + 2}: no amount for ${account}.`);
    else lines.push({ account, balance: amount });
  });
  return { lines, errors };
}

/** A sample trial balance in the import format, from the period's GL balances. */
export function sampleTrialBalance(accounts: readonly Account[], recs: readonly Reconciliation[]): string {
  const rows = accounts.map((a) => {
    const gl = recs.find((r) => r.accountNumber === a.number)?.glBalance ?? 0;
    return [a.number, `"${a.name}"`, gl > 0 ? gl.toFixed(2) : '', gl < 0 ? (-gl).toFixed(2) : ''].join(',');
  });
  return ['Account,Account Name,Debit,Credit', ...rows].join('\n');
}
