import type { Account, Company, TbLine, ValidationCheck } from './types';

export interface ParsedFile {
  kind: 'tb' | 'schedule' | 'other';
  /** Month end the file says it is for. */
  period?: string;
  columnsOk: boolean;
  missing: string[];
  lines: TbLine[];
  rows: number;
}

const TB_COLUMNS = ['company', 'account', 'name', 'currency', 'debit', 'credit'];

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === ',' && !q) {
      out.push(cur);
      cur = '';
    } else cur += c ?? '';
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Reads a CSV the way the inbox does: an optional "Period,YYYY-MM-DD" row,
 * then a header. A TB has company, account, name, currency, debit and
 * credit; an intercompany schedule has company, counterparty, account and
 * amount. Anything else is filed as a manual upload.
 */
export function parseFile(text: string): ParsedFile {
  const rows = text.split(/\r?\n/).filter((l) => l.trim() !== '').map(splitCsv);
  let period: string | undefined;
  let i = 0;
  if (rows[0]?.[0]?.toLowerCase() === 'period') {
    period = rows[0][1];
    i = 1;
  }
  const header = (rows[i] ?? []).map((h) => h.toLowerCase());
  const body = rows.slice(i + 1);
  const col = (name: string) => header.indexOf(name);
  if (header.includes('counterparty')) {
    const lines: TbLine[] = body.map((r) => ({ company: r[col('company')] ?? '', account: r[col('account')] ?? '', name: r[col('name')] ?? '', currency: r[col('currency')] ?? 'GBP', balance: Number(r[col('amount')] ?? 0) }));
    return { kind: 'schedule', ...(period ? { period } : {}), columnsOk: true, missing: [], lines, rows: body.length };
  }
  const tbLike = header.includes('account') && (header.includes('debit') || header.includes('credit'));
  if (!tbLike) return { kind: 'other', ...(period ? { period } : {}), columnsOk: false, missing: [], lines: [], rows: body.length };
  const missing = TB_COLUMNS.filter((c) => !header.includes(c));
  const lines: TbLine[] = body.map((r) => ({
    company: r[col('company')] ?? '',
    account: r[col('account')] ?? '',
    name: r[col('name')] ?? '',
    currency: r[col('currency')] ?? 'USD',
    balance: Math.round((Number(r[col('debit')] || 0) - Number(r[col('credit')] || 0)) * 100) / 100,
  }));
  return { kind: 'tb', ...(period ? { period } : {}), columnsOk: missing.length === 0, missing, lines, rows: body.length };
}

/** A TB as CSV, debit and credit columns. */
export function tbCsv(monthEnd: string, lines: readonly TbLine[]): string {
  const out = [`Period,${monthEnd}`, TB_COLUMNS.join(',')];
  for (const l of lines) out.push([l.company, l.account, `"${l.name}"`, l.currency, l.balance > 0 ? l.balance : 0, l.balance < 0 ? -l.balance : 0].join(','));
  return out.join('\n');
}

export function unmappedAccounts(accounts: readonly Account[], lines: readonly TbLine[]): TbLine[] {
  const known = new Set(accounts.map((a) => a.code));
  return lines.filter((l) => !known.has(l.account));
}

/** The six checks a TB passes before anything reads it (R2). */
function fmt(n: number): string {
  return `$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export function validateTb(parsed: ParsedFile, monthEnd: string, accounts: readonly Account[], companies: readonly Company[]): ValidationCheck[] {
  const debit = parsed.lines.reduce((s, l) => s + Math.max(0, l.balance), 0);
  const credit = parsed.lines.reduce((s, l) => s - Math.min(0, l.balance), 0);
  const diff = Math.round((debit - credit) * 100) / 100;
  const unmapped = unmappedAccounts(accounts, parsed.lines);
  const withAccounts = new Set(accounts.filter((a) => a.kind !== 'Memo').map((a) => a.company));
  const inClose = companies.filter((c) => c.inClose && withAccounts.has(c.code));
  const present = new Set(parsed.lines.map((l) => l.company));
  const missingCo = inClose.filter((c) => !present.has(c.code));
  const seen = new Set<string>();
  const dups: string[] = [];
  for (const l of parsed.lines) {
    const k = `${l.company}:${l.account}`;
    if (seen.has(k)) dups.push(l.account);
    seen.add(k);
  }
  return [
    { id: 'columns', label: 'Required columns present', passed: parsed.columnsOk, detail: parsed.columnsOk ? 'company, account, name, currency, debit, credit' : `Missing ${parsed.missing.join(', ')}` },
    { id: 'balanced', label: 'Debits equal credits', passed: diff === 0, detail: diff === 0 ? `${fmt(debit)} each side` : `Debits ${fmt(debit)}, credits ${fmt(credit)}: out by ${fmt(diff)}` },
    { id: 'period', label: 'Period matches the close', passed: parsed.period === monthEnd, detail: parsed.period === monthEnd ? `Period ${monthEnd}` : `File is for ${parsed.period ?? 'no period'}, close is ${monthEnd}` },
    { id: 'mapped', label: 'Every account mapped', passed: unmapped.length === 0, detail: unmapped.length === 0 ? 'All accounts mapped' : `${unmapped.length} unmapped: ${unmapped.map((l) => l.account).join(', ')}` },
    { id: 'complete', label: 'Every entity in the close present', passed: missingCo.length === 0, detail: missingCo.length === 0 ? `${present.size} entities` : `Missing ${missingCo.map((c) => c.code).join(', ')}` },
    { id: 'duplicates', label: 'No duplicate accounts', passed: dups.length === 0, detail: dups.length === 0 ? 'No duplicates' : `Duplicates: ${dups.join(', ')}` },
  ];
}

/** Lines for a TB from balances by account (the simulated ERP extract). */
export function linesFrom(accounts: readonly Account[], balances: Record<string, number>): TbLine[] {
  return accounts
    .filter((a) => a.kind !== 'Memo' && balances[a.code] !== undefined)
    .map((a) => ({ company: a.company, account: a.code, name: a.name, currency: a.company === 'UK-02' ? 'GBP' : a.company === 'CA-01' ? 'CAD' : 'USD', balance: balances[a.code] ?? 0 }));
}
