import { monthActivity, shownAmount } from './statements';
import type { Balances } from './statements';
import type { Account, Rule, RuleId, TeamId, Thresholds } from './types';

/** The deterministic checks the system runs on the TB before the AI writes a reason. */
export const RULES: Rule[] = [
  { id: 'suspense', name: 'Suspense or clearing account not zero', proposes: 'Clear or explain the balance', team: 'GL', enabled: true },
  { id: 'no-rec', name: 'Account with a balance and no reconciliation task', proposes: 'Reconcile the account', team: 'Account owner', enabled: true },
  { id: 'new-account', name: 'New account on the TB', proposes: 'Confirm mapping and owner', team: 'Financial reporting', enabled: true },
  { id: 'flux', name: 'Movement above the flux threshold', proposes: 'Explain the variance', team: 'Account owner', enabled: true },
  { id: 'recurring-low', name: 'Recurring expense missing or unusually low', proposes: 'Confirm the invoice or accrual', team: 'AP', enabled: true },
  { id: 'stale', name: 'Accrual or prepaid unchanged for months', proposes: 'Confirm the balance is still valid', team: 'GL', enabled: true },
  { id: 'wrong-sign', name: 'Balance on the wrong side', proposes: 'Investigate and reclassify', team: 'Account owner', enabled: true },
  { id: 'intercompany', name: 'Intercompany balances do not match', proposes: 'Resolve the difference', team: 'Intercompany', enabled: true },
  { id: 'deferred-rev', name: 'Deferred revenue moves differently from revenue', proposes: 'Explain the movement', team: 'Revenue', enabled: true },
  { id: 'reserve-ratio', name: 'Reserve ratio changed', proposes: 'Explain the reserve change', team: 'Account owner', enabled: true },
  { id: 'fx-debt', name: 'Foreign-currency or debt balance moved', proposes: 'Confirm remeasurement or classification', team: 'Treasury', enabled: true },
  { id: 'payroll-headcount', name: 'Payroll moves differently from headcount', proposes: 'Explain the payroll change', team: 'Payroll', enabled: true },
  { id: 'carry-forward', name: 'Item left open last month', proposes: 'Close the open item', team: 'Account owner', enabled: true },
];

export interface SuggestionDraft {
  rule: RuleId;
  account: string;
  team: TeamId;
  amount: number;
  comparison: string;
  reason: string;
  title: string;
  points: string[];
  makerId: string;
  checkerId: string;
  dueBd: number;
}

export interface RuleInput {
  accounts: readonly Account[];
  rules: readonly Rule[];
  thresholds: Thresholds;
  /** This month: BS balances and P&L year to date. */
  current: Balances;
  /** Last month-end, same basis. */
  prior: Balances;
  /** Last month's P&L activity. */
  priorMonth: Balances;
  history: Record<string, number[]>;
  headcount: { prior: number; current: number };
  openItems: readonly { account: string; text: string; ownerId: string }[];
}

const money = (n: number) => `$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
const short = (n: number) => (Math.abs(n) >= 1_000_000 ? `$${(Math.abs(n) / 1_000_000).toFixed(2)}M` : `$${Math.round(Math.abs(n) / 1000).toLocaleString('en-US')}K`);
const pct = (a: number, b: number) => (b === 0 ? 0 : ((a - b) / Math.abs(b)) * 100);

/**
 * Runs every enabled rule over the TB and returns the suggested points.
 * Each suggestion names the rule, the amount, what it was compared with
 * and a plain-English reason. Nothing here assigns work: a manager
 * accepts, edits or rejects each one first.
 */
function owner(a: Account): { team: Account['team']; makerId: string; checkerId: string } {
  return { team: a.team, makerId: a.makerId, checkerId: a.checkerId };
}

export function runRules(input: RuleInput): SuggestionDraft[] {
  const { accounts, thresholds: t, current, prior, priorMonth } = input;
  const on = new Set(input.rules.filter((r) => r.enabled).map((r) => r.id));
  const month = monthActivity(accounts, current, prior);
  const out: SuggestionDraft[] = [];
  const acct = (code: string) => accounts.find((a) => a.code === code);

  for (const a of accounts) {
    if (a.kind === 'Memo' || a.line === null) continue;
    const now = current[a.code] ?? 0;
    const was = prior[a.code] ?? 0;
    const tags = a.tags ?? [];

    if (on.has('suspense') && tags.includes('suspense') && now !== 0) {
      out.push({
        rule: 'suspense', account: a.code, ...owner(a), amount: now, dueBd: 3,
        comparison: `${money(now)} vs ${money(was)} in prior month`,
        reason: `Suspense should be zero at month-end. It holds ${money(now)} (was ${money(was)}).`,
        title: `Clear or explain the balance of ${money(now)}`,
        points: ['Identify the source of the balance', 'Confirm with Treasury against the bank statement', 'Confirm the balance was reclassified to the correct account in the ERP', `Clear or explain the balance of ${money(now)}`],
      });
    }

    if (on.has('stale') && (tags.includes('accrual') || tags.includes('prepaid'))) {
      const h = input.history[a.code] ?? [];
      const last = h.slice(-t.staleMonths);
      if (last.length >= t.staleMonths && now !== 0 && last.every((v) => v === now)) {
        out.push({
          rule: 'stale', account: a.code, ...owner(a), amount: now, dueBd: 3,
          comparison: `${money(now)} unchanged for ${t.staleMonths} months`,
          reason: `The balance has not moved in ${t.staleMonths} months; an accrual that never changes may no longer be needed.`,
          title: `Confirm the accrual is still valid (unchanged ${t.staleMonths} months)`,
          points: [`Confirm the accrual is still valid (unchanged ${t.staleMonths} months)`, 'Obtain the latest estimate from the owner or counsel', 'Release or adjust the accrual in the ERP if no longer needed'],
        });
      }
    }

    if (on.has('recurring-low') && tags.includes('recurring')) {
      const m = month[a.code] ?? 0;
      const pm = priorMonth[a.code] ?? 0;
      if (pm > 0 && m < pm * t.recurringLowShare) {
        out.push({
          rule: 'recurring-low', account: a.code, team: 'ap', makerId: 'lmorales', checkerId: 'rgomez', amount: m, dueBd: 3,
          comparison: `${short(m)} vs about ${short(pm)} a month`,
          reason: `${a.name} is ${short(m)} this month against about ${short(pm)} usually; the invoice or accrual may be missing.`,
          title: `Confirm the ${a.name.replace(/^Rent expense, /, '').replace(/ office$/, '')} rent invoice or accrual is booked`,
          points: [`Confirm the ${a.name.replace(/^Rent expense, /, '').replace(/ office$/, '')} rent invoice or accrual is booked`],
        });
      }
    }

    if (on.has('wrong-sign') && a.kind === 'BS' && !tags.includes('equity') && !tags.includes('ic-payable') && !tags.includes('ic-receivable')) {
      const wrong = a.normal === 'debit' ? now < 0 : now > 0;
      if (wrong) {
        out.push({
          rule: 'wrong-sign', account: a.code, ...owner(a), amount: now, dueBd: 3,
          comparison: `${a.normal === 'debit' ? 'credit' : 'debit'} balance of ${money(now)}`,
          reason: `${a.name} normally carries a ${a.normal} balance; it shows a ${a.normal === 'debit' ? 'credit' : 'debit'} of ${money(now)}.`,
          title: `Investigate the ${a.normal === 'debit' ? 'credit' : 'debit'} balance of ${money(now)} and reclassify`,
          points: [`Investigate the ${a.normal === 'debit' ? 'credit' : 'debit'} balance of ${money(now)} and reclassify`],
        });
      }
    }

    if (on.has('flux')) {
      const isPl = a.kind === 'PL';
      const v = isPl ? -(month[a.code] ?? 0) * (a.normal === 'credit' ? 1 : -1) : shownAmount(a, current);
      const w = isPl ? -(priorMonth[a.code] ?? 0) * (a.normal === 'credit' ? 1 : -1) : shownAmount(a, prior);
      const diff = v - w;
      const p = pct(v, w);
      const skip = tags.includes('suspense') || tags.includes('fx') || tags.includes('debt') || a.isNew;
      if (!skip && Math.abs(diff) >= t.fluxAmount && Math.abs(p) >= t.fluxPercent) {
        const sign = diff > 0 ? '+' : '−';
        out.push({
          rule: 'flux', account: a.code, ...owner(a), amount: diff, dueBd: isPl ? 4 : 3,
          comparison: `${sign}${Math.abs(p).toFixed(0)}% / ${sign}${short(diff)} vs ${isPl ? 'October' : 'October month-end'}`,
          reason: `${a.name} moved ${sign}${short(diff)} (${sign}${Math.abs(p).toFixed(0)}%), above the ${short(t.fluxAmount)} and ${t.fluxPercent}% threshold.`,
          title: `Explain the variance above threshold (${sign}${Math.abs(p).toFixed(0)}% vs October)`,
          points: [`Explain the variance above threshold (${sign}${Math.abs(p).toFixed(0)}% vs October)`],
        });
      }
    }

    if (on.has('no-rec') && a.kind === 'BS' && !a.reconciled && now !== 0) {
      out.push({
        rule: 'no-rec', account: a.code, ...owner(a), amount: now, dueBd: 3,
        comparison: `${money(now)}; no reconciliation task`,
        reason: `${a.name} carries ${money(now)} but no template task reconciles it.`,
        title: `Reconcile ${a.name.toLowerCase()} to supporting detail`,
        points: [`Reconcile ${a.name.toLowerCase()} to supporting detail`],
      });
    }

    if (on.has('new-account') && a.isNew) {
      out.push({
        rule: 'new-account', account: a.code, ...owner(a), amount: now, dueBd: 3,
        comparison: `new this month; ${money(now)}`,
        reason: `${a.code} ${a.name} appeared on the TB for the first time and was mapped by default.`,
        title: 'Confirm the mapping and owner of the new account',
        points: ['Confirm the mapping and owner of the new account'],
      });
    }

    if (on.has('fx-debt') && (tags.includes('fx') || tags.includes('debt'))) {
      const p = pct(now, was);
      const moved = tags.includes('fx') ? Math.abs(p) >= t.fluxPercent : now !== was;
      if (moved) {
        const fx = tags.includes('fx');
        out.push({
          rule: 'fx-debt', account: a.code, ...owner(a), amount: now - was, dueBd: 3,
          comparison: `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}% vs October`,
          reason: fx ? `${a.name} moved ${Math.abs(p).toFixed(1)}%; confirm it is remeasured at the month-end rate.` : `${a.name} changed by ${money(now - was)}; confirm the repayment and current / non-current split.`,
          title: fx ? 'Confirm remeasurement at the month-end rate' : 'Confirm the repayment and debt classification',
          points: [fx ? 'Confirm remeasurement at the month-end rate' : 'Confirm the repayment and debt classification'],
        });
      }
    }
  }

  if (on.has('intercompany')) {
    const rec = accounts.find((a) => a.tags?.includes('ic-receivable'));
    const pay = accounts.find((a) => a.tags?.includes('ic-payable'));
    if (rec && pay) {
      const diff = (current[rec.code] ?? 0) + (current[pay.code] ?? 0);
      if (diff !== 0) {
        out.push({
          rule: 'intercompany', account: rec.code, ...owner(rec), amount: diff, dueBd: 3,
          comparison: `${rec.company} ${money(current[rec.code] ?? 0)} vs ${pay.company} ${money(current[pay.code] ?? 0)}`,
          reason: `Intercompany ${rec.company} vs ${pay.company} differ by ${money(diff)}.`,
          title: `Resolve the intercompany difference of ${money(diff)}`,
          points: [`Resolve the intercompany difference of ${money(diff)} with ${pay.company}`, 'Confirm both entities booked the agreed balance'],
        });
      }
    }
  }

  if (on.has('deferred-rev')) {
    const dr = accounts.find((a) => a.tags?.includes('deferred-rev'));
    const rev = accounts.filter((a) => a.tags?.includes('revenue') && a.company === dr?.company);
    if (dr) {
      const revNow = rev.reduce((s, a) => s - (month[a.code] ?? 0), 0);
      const revWas = rev.reduce((s, a) => s - (priorMonth[a.code] ?? 0), 0);
      const rp = pct(revNow, revWas);
      const dp = pct(shownAmount(dr, current), shownAmount(dr, prior));
      if (Math.abs(rp - dp) >= t.fluxPercent) {
        out.push({
          rule: 'deferred-rev', account: dr.code, ...owner(dr), amount: shownAmount(dr, current) - shownAmount(dr, prior), dueBd: 3,
          comparison: `revenue ${rp >= 0 ? '+' : '−'}${Math.abs(rp).toFixed(0)}%, deferred revenue ${dp >= 0 ? '+' : '−'}${Math.abs(dp).toFixed(0)}%`,
          reason: `Revenue grew ${rp.toFixed(0)}% but deferred revenue only ${dp.toFixed(0)}%; check billings and releases.`,
          title: 'Explain why deferred revenue moved differently from revenue',
          points: ['Explain why deferred revenue moved differently from revenue'],
        });
      }
    }
  }

  if (on.has('reserve-ratio')) {
    const res = accounts.find((a) => a.tags?.includes('obsolescence'));
    const base = accounts.find((a) => a.tags?.includes('inventory'));
    if (res && base) {
      const rNow = Math.abs(current[res.code] ?? 0) / Math.max(1, current[base.code] ?? 0);
      const rWas = Math.abs(prior[res.code] ?? 0) / Math.max(1, prior[base.code] ?? 0);
      const delta = (rNow - rWas) * 100;
      if (Math.abs(delta) >= t.reserveRatioPts) {
        out.push({
          rule: 'reserve-ratio', account: res.code, ...owner(res), amount: (current[res.code] ?? 0) - (prior[res.code] ?? 0), dueBd: 3,
          comparison: `${(rNow * 100).toFixed(1)}% of inventory vs ${(rWas * 100).toFixed(1)}%`,
          reason: `The reserve moved from ${(rWas * 100).toFixed(1)}% to ${(rNow * 100).toFixed(1)}% of inventory.`,
          title: 'Explain the change in the reserve ratio',
          points: ['Explain the change in the reserve ratio'],
        });
      }
    }
  }

  if (on.has('payroll-headcount')) {
    const pay = accounts.find((a) => a.tags?.includes('payroll'));
    if (pay) {
      const pp = pct(shownAmount(pay, current), shownAmount(pay, prior));
      const hp = pct(input.headcount.current, input.headcount.prior);
      if (Math.abs(pp - hp) >= t.fluxPercent) {
        out.push({
          rule: 'payroll-headcount', account: pay.code, ...owner(pay), amount: shownAmount(pay, current) - shownAmount(pay, prior), dueBd: 3,
          comparison: `payroll liabilities ${pp >= 0 ? '+' : '−'}${Math.abs(pp).toFixed(0)}%, headcount ${hp >= 0 ? '+' : '−'}${Math.abs(hp).toFixed(1)}%`,
          reason: `Payroll liabilities moved ${pp.toFixed(0)}% while headcount moved ${hp.toFixed(1)}%.`,
          title: 'Explain the payroll change against headcount',
          points: ['Explain the payroll change against headcount'],
        });
      }
    }
  }

  if (on.has('carry-forward')) {
    for (const item of input.openItems) {
      const a = acct(item.account);
      if (!a) continue;
      out.push({
        rule: 'carry-forward', account: a.code, ...owner(a), makerId: item.ownerId, amount: current[a.code] ?? 0, dueBd: 3,
        comparison: 'open since October',
        reason: `Carried from October: ${item.text}.`,
        title: `Close the open item from October: ${item.text}`,
        points: [`Close the open item from October: ${item.text}`],
      });
    }
  }

  return out;
}
