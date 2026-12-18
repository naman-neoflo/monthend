import type { Account, StatementLine, TbLine } from './types';

/** Balances by account code, signed: debit positive. */
export type Balances = Record<string, number>;

export function balancesOf(lines: readonly TbLine[]): Balances {
  const out: Balances = {};
  for (const l of lines) out[l.account] = (out[l.account] ?? 0) + l.balance;
  return out;
}

function lineTotal(accounts: readonly Account[], b: Balances, line: StatementLine): number {
  let t = 0;
  for (const a of accounts) if (a.line === line) t += b[a.code] ?? 0;
  return t;
}

export interface StatementRow {
  key: string;
  label: string;
  /** Values per column, already in presentation sign (assets, liabilities, income positive). */
  values: number[];
  kind: 'line' | 'subtotal' | 'total' | 'heading' | 'eps';
  /** Account codes behind a line, for drill-down. */
  accounts?: string[];
  indent?: boolean;
}

interface Def {
  key: string;
  label: string;
  lines?: StatementLine[];
  sign?: 1 | -1;
  kind: StatementRow['kind'];
  sum?: string[];
}

const BS: Def[] = [
  { key: 'h-ca', label: 'Current assets', kind: 'heading' },
  { key: 'cash', label: 'Cash and cash equivalents', lines: ['cash'], sign: 1, kind: 'line' },
  { key: 'ar', label: 'Accounts receivable, net of allowance', lines: ['ar'], sign: 1, kind: 'line' },
  { key: 'ca', label: 'Contract assets', lines: ['contract-assets'], sign: 1, kind: 'line' },
  { key: 'inv', label: 'Inventories', lines: ['inventories'], sign: 1, kind: 'line' },
  { key: 'pre', label: 'Prepaid expenses and other current assets', lines: ['prepaid'], sign: 1, kind: 'line' },
  { key: 'tca', label: 'Total current assets', kind: 'subtotal', sum: ['cash', 'ar', 'ca', 'inv', 'pre'] },
  { key: 'ppe', label: 'Property and equipment, net', lines: ['ppe'], sign: 1, kind: 'line' },
  { key: 'rou', label: 'Operating lease right-of-use assets', lines: ['rou'], sign: 1, kind: 'line' },
  { key: 'int', label: 'Intangible assets, net', lines: ['intangibles'], sign: 1, kind: 'line' },
  { key: 'gw', label: 'Goodwill', lines: ['goodwill'], sign: 1, kind: 'line' },
  { key: 'dta', label: 'Deferred tax assets', lines: ['dta'], sign: 1, kind: 'line' },
  { key: 'onca', label: 'Other noncurrent assets', lines: ['other-nca'], sign: 1, kind: 'line' },
  { key: 'ta', label: 'Total assets', kind: 'total', sum: ['tca', 'ppe', 'rou', 'int', 'gw', 'dta', 'onca'] },
  { key: 'h-cl', label: 'Current liabilities', kind: 'heading' },
  { key: 'ap', label: 'Accounts payable', lines: ['ap'], sign: -1, kind: 'line' },
  { key: 'acc', label: 'Accrued expenses and other current liabilities', lines: ['accrued'], sign: -1, kind: 'line' },
  { key: 'dr', label: 'Deferred revenue, current', lines: ['deferred-rev'], sign: -1, kind: 'line' },
  { key: 'lc', label: 'Operating lease liabilities, current', lines: ['lease-current'], sign: -1, kind: 'line' },
  { key: 'dc', label: 'Current portion of long-term debt', lines: ['debt-current'], sign: -1, kind: 'line' },
  { key: 'tcl', label: 'Total current liabilities', kind: 'subtotal', sum: ['ap', 'acc', 'dr', 'lc', 'dc'] },
  { key: 'ltd', label: 'Long-term debt, net', lines: ['debt-lt'], sign: -1, kind: 'line' },
  { key: 'lnc', label: 'Operating lease liabilities, noncurrent', lines: ['lease-nc'], sign: -1, kind: 'line' },
  { key: 'drnc', label: 'Deferred revenue, noncurrent', lines: ['deferred-rev-nc'], sign: -1, kind: 'line' },
  { key: 'oncl', label: 'Other noncurrent liabilities', lines: ['other-ncl'], sign: -1, kind: 'line' },
  { key: 'tl', label: 'Total liabilities', kind: 'subtotal', sum: ['tcl', 'ltd', 'lnc', 'drnc', 'oncl'] },
  { key: 'h-eq', label: "Stockholders' equity", kind: 'heading' },
  { key: 'cs', label: 'Common stock', lines: ['common-stock'], sign: -1, kind: 'line' },
  { key: 'apic', label: 'Additional paid-in capital', lines: ['apic'], sign: -1, kind: 'line' },
  { key: 'aoci', label: 'Accumulated other comprehensive loss', lines: ['aoci'], sign: -1, kind: 'line' },
  { key: 're', label: 'Retained earnings', lines: ['retained-earnings'], sign: -1, kind: 'line' },
  { key: 'te', label: "Total stockholders' equity", kind: 'subtotal', sum: ['cs', 'apic', 'aoci', 're'] },
  { key: 'tle', label: "Total liabilities and stockholders' equity", kind: 'total', sum: ['tl', 'te'] },
];

const PL: Def[] = [
  { key: 'rs', label: 'Subscription revenue', lines: ['rev-subscription'], sign: -1, kind: 'line' },
  { key: 'rp', label: 'Professional services revenue', lines: ['rev-services'], sign: -1, kind: 'line' },
  { key: 'rev', label: 'Total revenue', kind: 'subtotal', sum: ['rs', 'rp'] },
  { key: 'cs', label: 'Cost of subscription revenue', lines: ['cor-subscription'], sign: -1, kind: 'line' },
  { key: 'cp', label: 'Cost of professional services', lines: ['cor-services'], sign: -1, kind: 'line' },
  { key: 'gp', label: 'Gross profit', kind: 'subtotal', sum: ['rev', 'cs', 'cp'] },
  { key: 'rnd', label: 'Research and development', lines: ['rnd'], sign: -1, kind: 'line' },
  { key: 'snm', label: 'Sales and marketing', lines: ['snm'], sign: -1, kind: 'line' },
  { key: 'gna', label: 'General and administrative', lines: ['gna'], sign: -1, kind: 'line' },
  { key: 'oi', label: 'Income from operations', kind: 'subtotal', sum: ['gp', 'rnd', 'snm', 'gna'] },
  { key: 'int', label: 'Interest expense', lines: ['interest'], sign: -1, kind: 'line' },
  { key: 'oth', label: 'Other income (expense), net', lines: ['other-income'], sign: -1, kind: 'line' },
  { key: 'pti', label: 'Income before income taxes', kind: 'subtotal', sum: ['oi', 'int', 'oth'] },
  { key: 'tax', label: 'Provision for income taxes', lines: ['tax-provision'], sign: -1, kind: 'line' },
  { key: 'ni', label: 'Net income', kind: 'total', sum: ['pti', 'tax'] },
];

function build(defs: readonly Def[], accounts: readonly Account[], columns: readonly Balances[], extra?: (key: string, col: number) => number): StatementRow[] {
  const vals = new Map<string, number[]>();
  const rows: StatementRow[] = [];
  for (const d of defs) {
    let values: number[];
    if (d.kind === 'heading') values = [];
    else if (d.sum) values = columns.map((_, i) => (d.sum ?? []).reduce((t, k) => t + (vals.get(k)?.[i] ?? 0), 0));
    else values = columns.map((b, i) => (d.lines ?? []).reduce((t, l) => t + lineTotal(accounts, b, l), 0) * (d.sign ?? 1) + (extra ? extra(d.key, i) : 0));
    vals.set(d.key, values);
    const codes = d.lines ? accounts.filter((a) => a.line && (d.lines ?? []).includes(a.line)).map((a) => a.code) : undefined;
    rows.push({ key: d.key, label: d.label, values, kind: d.kind, ...(codes ? { accounts: codes } : {}), ...(d.kind === 'line' ? { indent: true } : {}) });
  }
  return rows;
}

/** Year-to-date net income from YTD P&L balances (credit-positive result). */
export function netIncome(accounts: readonly Account[], b: Balances): number {
  let t = 0;
  for (const a of accounts) if (a.kind === 'PL') t -= b[a.code] ?? 0;
  return t;
}

/**
 * Balance sheet (ASC 210 classified layout) for this month and last
 * month-end. Retained earnings take this year's net income to date, so
 * assets equal liabilities plus equity.
 */
export function balanceSheet(accounts: readonly Account[], current: Balances, prior: Balances): StatementRow[] {
  const cols = [current, prior];
  return build(BS, accounts, cols, (key, i) => (key === 're' ? netIncome(accounts, cols[i] ?? {}) : 0));
}

/** Month activity for P&L accounts: this YTD less last month's YTD. */
export function monthActivity(accounts: readonly Account[], ytd: Balances, priorYtd: Balances): Balances {
  const out: Balances = {};
  for (const a of accounts) if (a.kind === 'PL') out[a.code] = (ytd[a.code] ?? 0) - (priorYtd[a.code] ?? 0);
  return out;
}

export const SHARES = { basic: 12_000_000, diluted: 12_600_000 };

/** Statement of operations (ASC 220, single-step to net income) with EPS: this month, last month, year to date. */
export function profitAndLoss(accounts: readonly Account[], month: Balances, priorMonth: Balances, ytd: Balances, isPublic: boolean): StatementRow[] {
  const rows = build(PL, accounts, [month, priorMonth, ytd]);
  if (!isPublic) return rows;
  const ni = rows.find((r) => r.key === 'ni')?.values ?? [];
  rows.push({ key: 'eps-h', label: 'Earnings per share', values: [], kind: 'heading' });
  rows.push({ key: 'eps-b', label: 'Basic', values: ni.map((v) => v / SHARES.basic), kind: 'eps', indent: true });
  rows.push({ key: 'eps-d', label: 'Diluted', values: ni.map((v) => v / SHARES.diluted), kind: 'eps', indent: true });
  rows.push({ key: 'sh-b', label: 'Weighted-average shares, basic (thousands)', values: ni.map(() => SHARES.basic / 1000), kind: 'eps', indent: true });
  rows.push({ key: 'sh-d', label: 'Weighted-average shares, diluted (thousands)', values: ni.map(() => SHARES.diluted / 1000), kind: 'eps', indent: true });
  return rows;
}

/** Statement amount for one account, presentation sign (credit-normal accounts shown positive). */
export function shownAmount(a: Account, b: Balances): number {
  const v = b[a.code] ?? 0;
  return a.normal === 'credit' ? -v : v;
}
