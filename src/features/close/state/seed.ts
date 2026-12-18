import {
  buildChecklist,
  decideSuggestion,
  postMessage,
  pullTb,
  receiveFile,
  release,
  reminderSweep,
} from '../model/actions';
import type { CloseState, CloseTask, Evidence, JobRun, Period, PointStatus, Result, ReviewStatus } from '../model/types';
import { addMinutes } from '../model/calendar';
import { needsSecondSignoff, secondSigner, SYSTEM_ID } from '../model/close';
import { RULES } from '../model/rules';
import { digest, withAudit } from '../model/records';
import { monthActivity } from '../model/statements';
import { ACCOUNTS, BUDGET, ERP_ACCOUNT_COUNT, HISTORY, NEW_ACCOUNT_CODES, NOV_TB, OCT_MONTH, OCT_TB, OPEN_ITEMS } from '../mocks/accounts.mock';
import { COMPANIES, HOLIDAYS, TEAMS, USERS } from '../mocks/people.mock';
import { APPROVALS, COMPANY_NAME, CONNECTIONS, FINDINGS, HEADCOUNT, SCHEDULES, SCOPE, THRESHOLDS, UK02_SCHEDULE, UPLOADS } from '../mocks/settings.mock';
import { TEMPLATE } from '../mocks/template.mock';

/** The demo clock starts here: BD+3, Thursday December 3, 2026, 8:30 AM. */
export const DEMO_NOW = '2026-12-03T08:30';

function emptyPeriod(id: string, monthEnd: string): Period {
  return { id, monthEnd, status: 'Setup', releases: [], tbLoads: [], suggestions: [], tasks: [], signoffs: [], reopenings: [], postCloseAdjustments: 0, feedback: {} };
}

function plus(from: Record<string, number>, delta: Record<string, number>): Record<string, number> {
  const out = { ...from };
  for (const [k, v] of Object.entries(delta)) out[k] = (out[k] ?? 0) + v;
  return out;
}

/** The simulated ERP: November v1 and its BD+4 refresh (a $300K professional fee accrual), and December. */
function erpData() {
  const accounts = ACCOUNTS;
  const novRefresh = plus(NOV_TB, { '6400': 300_000, '2100': -300_000 });
  const novMonth = monthActivity(accounts, novRefresh, OCT_TB);
  const plDelta: Record<string, number> = {};
  let net = 0;
  for (const a of accounts) {
    if (a.kind !== 'PL') continue;
    const d = Math.round((novMonth[a.code] ?? 0) * 1.03);
    plDelta[a.code] = d;
    net += d;
  }
  const decV1 = plus(novRefresh, { ...plDelta, '1010': -net, '1999': -12_450, '1200': 12_450, '1550': -175_000, '1500': 175_000 });
  const decRefresh = plus(decV1, { '2100': -40_000, '6100': 40_000 });
  return {
    'P-2026-11': { v1: NOV_TB, refresh: novRefresh, prior: OCT_TB, priorMonth: OCT_MONTH },
    'P-2026-12': { v1: decV1, refresh: decRefresh, prior: novRefresh, priorMonth: novMonth },
  };
}

function base(): CloseState {
  return {
    companyName: COMPANY_NAME,
    scope: SCOPE,
    users: USERS,
    teams: TEAMS,
    companies: COMPANIES,
    holidays: HOLIDAYS,
    accounts: ACCOUNTS.map((a) => (NEW_ACCOUNT_CODES.includes(a.code) ? Object.assign({}, a, { isNew: true }) : a)),
    template: TEMPLATE,
    templateVersion: { version: 12, approvedAt: '2026-10-28T15:10', approvedBy: 'mchen' },
    rules: RULES,
    thresholds: THRESHOLDS,
    periods: [emptyPeriod('P-2026-11', '2026-11-30'), emptyPeriod('P-2026-12', '2026-12-31')],
    currentPeriodId: 'P-2026-11',
    now: '2026-11-20T16:00',
    inbox: [],
    runs: [],
    notices: [],
    emails: [],
    preferences: [],
    audit: [],
    changes: [
      { id: 'CR-901', at: '2026-10-21T11:05', object: 'Thresholds', change: 'Flux threshold (amount)', oldValue: '200000', newValue: '250000', scope: 'Setting', requestedBy: 'ewu', approverId: 'mchen', status: 'Approved', decidedAt: '2026-10-21T14:30' },
      { id: 'CR-902', at: '2026-10-27T09:40', object: 'Template GL-06', change: 'Manual JE review threshold', oldValue: '$25,000', newValue: '$50,000', scope: 'Template going forward', requestedBy: 'rgomez', approverId: 'mchen', status: 'Approved', decidedAt: '2026-10-28T15:10' },
      { id: 'CR-904', at: '2026-12-02T15:30', object: 'Upload responsibility', change: 'Payroll register backup', oldValue: 'Nina Petrova', newValue: 'Lina Morales', scope: 'Setting', requestedBy: 'lmorales', approverId: 'mchen', status: 'Pending', apply: { kind: 'upload-backup', uploadId: 'UP-3', backupId: 'lmorales' } },
      { id: 'CR-903', at: '2026-11-18T16:20', object: 'Upload responsibility', change: 'Legal update letter backup', oldValue: 'Rahul Gomez', newValue: 'David Ross', scope: 'Setting', requestedBy: 'mchen', approverId: 'dross', status: 'Approved', decidedAt: '2026-11-19T09:05' },
    ],
    uploads: UPLOADS,
    connections: CONNECTIONS,
    schedules: SCHEDULES,
    approvals: APPROVALS,
    shares: [],
    findings: FINDINGS,
    aiDown: false,
    mfaPassed: [],
    budget: BUDGET,
    headcount: HEADCOUNT,
    acceptedHistory: { 'stale:2150': 2, 'suspense:1999': 0 },
    erp: erpData(),
    isPublic: true,
    history: HISTORY,
    openItems: OPEN_ITEMS,
    erpAccountCount: ERP_ACCOUNT_COUNT,
    seq: 1000,
  };
}

/** Scheduled jobs that ran before the demo starts. */
function historyRuns(): JobRun[] {
  const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
  const out: JobRun[] = [];
  let n = 900;
  for (const d of days) {
    out.push({ id: `R-${n++}`, job: 'bank-feed', label: 'Bank feed import', startedAt: `${d}T07:30`, durationMs: 41_000, result: 'Succeeded', output: '6 accounts, 412 lines' });
    if (d >= '2026-12-01') {
      out.push({ id: `R-${n++}`, job: 'daily-summary', label: 'Daily summary emails', startedAt: `${d}T08:00`, durationMs: 12_000, result: 'Succeeded', output: d === '2026-12-01' ? 'Pre-close summary to 9 people' : '31 emails sent' });
      out.push({ id: `R-${n++}`, job: 'reminders', label: 'Due-date reminders', startedAt: `${d}T08:00`, durationMs: 6_000, result: 'Succeeded', output: d === '2026-12-03' ? '9 reminders sent' : d === '2026-12-02' ? '14 reminders sent' : '11 reminders sent' });
    }
    if (d >= '2026-12-02') out.push({ id: `R-${n++}`, job: 'escalation', label: 'Escalation check', startedAt: `${d}T09:00`, durationMs: 3_000, result: 'Succeeded', output: d === '2026-12-03' ? '2 points escalated to Maria' : '1 point escalated to Maria' });
  }
  out.push({ id: 'R-1132', job: 'tb-refresh', label: 'Trial balance refresh (v2)', startedAt: '2026-12-04T16:00', durationMs: 0, result: 'Scheduled', output: 'Runs automatically' });
  return out.filter((r) => r.startedAt <= DEMO_NOW || r.result === 'Scheduled');
}

function step(r: Result): CloseState {
  if (!r.ok) throw new Error(`Seed step failed: ${r.error}`);
  return r.state;
}

const at = (s: CloseState, now: string): CloseState => ({ ...s, now });

/**
 * Where each task stands on BD+3 morning, point by point: C Completed,
 * I In process, N Not started, A Not applicable (approved). Then the
 * review: ap approved (and signed off), ap2 approved awaiting second
 * sign-off, sb submitted, op open.
 */
const PLAN: Record<string, [string, 'ap' | 'ap2' | 'sb' | 'op']> = {
  'REV-01': ['CCC', 'ap'], 'REV-02': ['CCC', 'ap'], 'REV-03': ['CC', 'ap'], 'REV-04': ['CC', 'ap'], 'REV-05': ['CCC', 'ap2'], 'REV-06': ['CC', 'ap'], 'REV-07': ['CCC', 'ap'], 'REV-08': ['CCC', 'ap'], 'REV-09': ['CC', 'ap'], 'REV-10': ['INN', 'op'],
  'AR-01': ['CC', 'ap'], 'AR-02': ['CCC', 'ap'], 'AR-03': ['CC', 'ap'], 'AR-04': ['CCC', 'ap2'], 'AR-05': ['CC', 'ap'], 'AR-06': ['CC', 'sb'], 'AR-07': ['N', 'op'], 'AR-08': ['CCC', 'sb'],
  'AP-01': ['CC', 'ap'], 'AP-02': ['CCC', 'ap'], 'AP-03': ['CC', 'sb'], 'AP-04': ['CC', 'sb'], 'AP-05': ['CCC', 'ap'], 'AP-06': ['CCC', 'ap'], 'AP-07': ['CI', 'op'], 'AP-08': ['CC', 'ap'], 'AP-09': ['CC', 'ap'], 'AP-10': ['NNN', 'op'],
  'PAY-01': ['CCC', 'ap'], 'PAY-02': ['CC', 'ap'], 'PAY-03': ['CC', 'ap'], 'PAY-04': ['CC', 'ap'], 'PAY-05': ['CC', 'ap'], 'PAY-06': ['CC', 'ap'],
  'TRS-01': ['IN', 'op'], 'TRS-02': ['CC', 'ap'], 'TRS-03': ['CC', 'ap'], 'TRS-04': ['CC', 'ap'], 'TRS-05': ['CC', 'sb'], 'TRS-06': ['A', 'ap'],
  'IC-01': ['CI', 'op'], 'IC-02': ['CCI', 'op'], 'IC-03': ['CN', 'op'], 'IC-04': ['CC', 'sb'], 'IC-05': ['A', 'ap'], 'IC-06': ['NN', 'op'],
  'TAX-01': ['CCCC', 'sb'], 'TAX-02': ['CCC', 'ap'], 'TAX-03': ['INN', 'op'], 'TAX-04': ['INN', 'op'], 'TAX-05': ['NNN', 'op'],
  'GL-01': ['A', 'ap'], 'GL-02': ['CCCCC', 'sb'], 'GL-03': ['CI', 'op'], 'GL-04': ['CCCC', 'sb'], 'GL-05': ['NN', 'op'], 'GL-06': ['CIN', 'op'], 'GL-07': ['NNNN', 'op'], 'EQ-01': ['CC', 'sb'], 'EQ-02': ['A', 'ap'], 'EQ-03': ['CC', 'sb'],
  'FA-01': ['CC', 'ap'], 'FA-02': ['CC', 'ap'], 'FA-03': ['C', 'ap'], 'FA-04': ['CC', 'ap'], 'FA-07': ['CC', 'sb'], 'INV-01': ['A', 'ap'], 'INV-02': ['A', 'ap'], 'INV-03': ['C', 'ap'], 'INV-04': ['C', 'sb'], 'INV-05': ['C', 'ap'],
  'FR-01': ['CC', 'ap'], 'FR-02': ['C', 'ap'], 'FR-03': ['CC', 'ap'], 'FR-04': ['N', 'op'], 'FR-05': ['N', 'op'], 'FR-06': ['N', 'op'], 'FR-07': ['NN', 'op'], 'FR-11': ['NN', 'op'], 'FR-12': ['NN', 'op'], 'FPA-01': ['CCI', 'op'], 'FPA-02': ['NN', 'op'], 'FPA-03': ['NN', 'op'], 'LEG-01': ['CC', 'sb'], 'LEG-02': ['C', 'sb'], 'SOX-01': ['NN', 'op'],
  // Suggested points, by account.
  '1999': ['CCIN', 'op'], '2150': ['NNN', 'op'], '6110': ['N', 'op'], '2050': ['N', 'op'], '4000': ['N', 'op'], '2400': ['N', 'op'], '1410': ['NN', 'op'], '1220': ['N', 'op'],
  '1010': ['N', 'op'], '1020': ['I', 'op'], '2550': ['C', 'ap'], '2210': ['C', 'ap'], '6450': ['C', 'ap'], '2700': ['N', 'op'], '1550': ['N', 'op'], '1310': ['I', 'op'],
};

const NA_REASON: Record<string, string> = {
  'GL-01': 'No auto-reversing entries were booked in October for professional fees.',
  'TRS-06': 'No hedging relationships designated.',
  'IC-05': 'All subsidiaries are wholly owned; no non-controlling interest.',
  'EQ-02': 'No dividends declared in November.',
  'INV-01': 'Counts are quarterly; November uses the perpetual rollforward reviewed in INV-03.',
  'INV-02': 'No inventory in transit or on consignment at month-end.',
};

const SPECIAL_FILES: Record<string, string[]> = {
  '1999': ['Suspense_1999_analysis.xlsx', 'Bank_statement_Nov29.pdf'],
};

function fileName(t: CloseTask, i: number): string {
  const special = SPECIAL_FILES[t.account];
  if (t.source === 'Suggested' && special?.[i]) return special[i] ?? '';
  const slug = t.title.replace(/[^A-Za-z ]/g, '').split(' ').slice(0, 3).join('_');
  return `${t.templateId ?? t.account}_${slug}_Nov${i > 0 ? `_${i + 1}` : ''}.${i % 2 === 0 ? 'xlsx' : 'pdf'}`;
}

const CODE: Record<string, PointStatus> = { C: 'Completed', I: 'In process', N: 'Not started', A: 'Not applicable' };

/** Times the work was done: spread from BD+1 morning to BD+2 evening. */
function workTime(i: number): string {
  const slots = ['2026-12-01T13:15', '2026-12-01T15:40', '2026-12-01T17:05', '2026-12-02T09:20', '2026-12-02T11:45', '2026-12-02T14:10', '2026-12-02T16:30'];
  return slots[i % slots.length] ?? '2026-12-02T12:00';
}

function applyPlan(state: CloseState): CloseState {
  let s = state;
  const period = s.periods.find((p) => p.id === 'P-2026-11');
  if (!period) return s;
  const tasks: CloseTask[] = period.tasks.map((t, idx) => {
    const key = t.source === 'Suggested' ? t.account : (t.templateId ?? '');
    const plan = PLAN[key];
    if (!plan) return t;
    const [codes, review] = plan;
    const when = t.dueBd <= 0 ? '2026-11-30T15:00' : workTime(idx);
    const points = t.points.map((p, i) => {
      const status = CODE[codes[i] ?? 'N'] ?? 'Not started';
      const withFile = status === 'Completed' || (status === 'In process' && i === 0 && t.account !== '1999');
      const evidence: Evidence[] = withFile ? [{ id: `${p.id}-EV`, name: fileName(t, i), size: 24_000 + ((idx * 7919 + i * 104_729) % 900_000), uploadedBy: t.makerId, at: when, sha256: digest(`${p.id}:${fileName(t, i)}`) + digest(fileName(t, i)) + digest(p.id) + digest(t.id) }] : [];
      if (status === 'Not applicable') return { ...p, status, evidence, naReason: NA_REASON[key] ?? 'Does not apply this month.', naApprovedBy: t.keyControl ? 'mchen' : t.checkerId };
      return { ...p, status, evidence };
    });
    const submitAt = addMinutes(when, 25);
    const approveAt = addMinutes(when, 180);
    const history: CloseTask['history'] = [];
    let rv: ReviewStatus = 'Open';
    let second: CloseTask['secondSignoff'];
    if (review === 'sb' || review === 'ap' || review === 'ap2') {
      history.push({ kind: 'submit', userId: t.makerId, at: submitAt });
      rv = 'Submitted for review';
    }
    if (review === 'ap' || review === 'ap2') {
      history.push({ kind: 'approve', userId: t.checkerId, at: approveAt });
      rv = 'Approved';
      if (review === 'ap' && needsSecondSignoff(t)) {
        const who = secondSigner(s, t);
        second = { userId: who, at: addMinutes(approveAt, 60) };
        history.push({ kind: 'second_signoff', userId: who, at: second.at });
      }
    }
    return { ...t, points, review: rv, history, ...(second ? { secondSignoff: second } : {}) };
  });
  s = { ...s, periods: s.periods.map((p) => (p.id === period.id ? { ...p, tasks } : p)) };
  // The audit trail for that work, in time order.
  const events = tasks.flatMap((t) =>
    t.points
      .filter((p) => p.status !== 'Not started').map((p) => ({ at: p.evidence[0]?.at ?? '2026-12-02T10:00', userId: t.makerId, object: 'Checklist point', id: `${t.account} #${p.slNo}`, action: 'Status changed', old: 'Not started', now: String(p.status) }))
      .concat(
        t.history.map((h) => ({ at: h.at, userId: h.userId, object: 'Account', id: `${t.account} ${t.title}`, action: h.kind === 'submit' ? 'Submitted for review' : h.kind === 'approve' ? 'Approved' : 'Second-level sign-off', old: '', now: '' })),
      ),
  );
  events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  for (const e of events) s = withAudit(at(s, e.at), e.userId, e.object, e.id, e.action, e.old, e.now);
  return s;
}

function taskByAccount(s: CloseState, account: string, source: CloseTask['source']): CloseTask | undefined {
  return s.periods.find((p) => p.id === 'P-2026-11')?.tasks.find((t) => t.account === account && t.source === source);
}

/**
 * Builds the November close by replaying what happened: the calendar and
 * pre-close tasks on BD-3, the ERP pull and checks on BD+1, managers'
 * decisions, the release at 11:34 AM, two days of work, and the morning
 * of BD+3. Every number on screen comes from these records.
 */
export function buildSeed(): CloseState {
  let s = base();
  s = withAudit(s, 'mchen', 'Calendar', 'November 2026', 'Close calendar published', '', 'BD0 Mon Nov 30; holidays Nov 26, 27; target BD+5');
  s = at(s, '2026-11-23T08:00');
  s = step(buildChecklist(s, SYSTEM_ID, 'P-2026-11'));
  s = at(s, '2026-11-23T09:00');
  s = step(release(s, 'mchen', 'P-2026-11', 'pre'));
  s = { ...s, inbox: [{ id: 'IN-PAY', periodId: 'P-2026-11', kind: 'Payroll register', title: 'Payroll register · November', source: 'Payroll system', receivedAt: '2026-11-30T18:00', size: '214 employees', status: 'Processed', steps: [{ label: 'Received', at: '2026-11-30T18:00', detail: '214 employees', state: 'done' }, { label: 'Validated', at: '2026-11-30T18:01', detail: 'Headcount agrees to HR', state: 'done' }] }, ...s.inbox] };
  s = { ...s, inbox: [{ id: 'IN-BANK', periodId: 'P-2026-11', kind: 'Bank statements', title: 'Bank statements · 6 accounts', source: 'Bank feed', receivedAt: '2026-12-01T07:30', size: '2,318 lines', status: 'Processed', steps: [{ label: 'Received', at: '2026-12-01T07:30', detail: '6 accounts', state: 'done' }, { label: 'Validated', at: '2026-12-01T07:31', detail: 'Opening balances agree', state: 'done' }] }, ...s.inbox] };
  s = at(s, '2026-12-01T09:02');
  s = step(pullTb(s, SYSTEM_ID, 'P-2026-11'));
  s = { ...s, inbox: [{ id: 'IN-SUB', periodId: 'P-2026-11', kind: 'Subledgers', title: 'AP and AR subledgers', source: 'Accounting system (ERP)', receivedAt: '2026-12-01T09:02', size: '2 files', status: 'Processed', steps: [{ label: 'Received', at: '2026-12-01T09:02', detail: '2 files', state: 'done' }, { label: 'Validated', at: '2026-12-01T09:03', detail: 'Subledgers tie to the GL', state: 'done' }] }, ...s.inbox] };
  s = at(s, '2026-12-01T09:06');
  s = step(buildChecklist(s, SYSTEM_ID, 'P-2026-11'));
  const period = s.periods.find((p) => p.id === 'P-2026-11');
  let minute = 0;
  for (const sug of period?.suggestions ?? []) {
    const mgr = s.teams.find((t) => t.id === sug.team)?.managerId ?? 'mchen';
    s = at(s, addMinutes('2026-12-01T10:05', minute));
    minute += 4;
    s = step(decideSuggestion(s, mgr, 'P-2026-11', sug.id, 'Accepted'));
  }
  s = at(s, '2026-12-01T11:34');
  s = step(release(s, 'mchen', 'P-2026-11', 'main'));
  s = applyPlan(s);
  // Chat on the suspense account (AT-22 shape).
  const sus = taskByAccount(s, '1999', 'Suggested');
  if (sus) {
    s = { ...s, periods: s.periods.map((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === sus.id ? { ...t, matchNote: 'The system matched this balance to a Nov 29 customer wire of $12,450 (98% match).' } : t)) })) };
    s = at(s, '2026-12-02T10:14');
    s = step(postMessage(s, 'pshah', sus.id, '@Treasury can you confirm the Nov 29 wire from customer 4471?'));
    s = at(s, '2026-12-02T10:41');
    s = step(postMessage(s, 'dlee', sus.id, 'Confirmed, it is an overpayment. Bank statement attached.', { name: 'Bank_statement_Nov29.pdf', size: 182_000, sha256: digest('bank-nov29') + digest('bank') + digest('nov29') + digest('wire') }));
    s = at(s, '2026-12-02T13:50');
    s = step(postMessage(s, 'pshah', sus.id, 'Asked AR to reclassify in the ERP. Will confirm once done.'));
  }
  const ic = taskByAccount(s, '1410', 'Suggested');
  if (ic) {
    s = at(s, '2026-12-02T16:05');
    s = step(postMessage(s, 'akumar', ic.id, 'UK-02 booked $8,200 less. Waiting on UK-02 to confirm the October management fee.'));
  }
  const trs = s.periods.find((p) => p.id === 'P-2026-11')?.tasks.find((t) => t.templateId === 'TRS-01');
  if (trs) {
    s = at(s, '2026-12-02T17:20');
    s = step(postMessage(s, 'dlee', trs.id, '4 of 6 accounts reconciled. The two GBP accounts will be done by 2 PM tomorrow.'));
  }
  s = at(s, '2026-12-02T10:20');
  s = step(receiveFile(s, 'akumar', 'P-2026-11', 'Intercompany schedule · UK-02', 9_800, UK02_SCHEDULE));
  s = {
    ...s,
    inbox: [
      ...s.inbox,
      { id: 'IN-REFRESH', periodId: 'P-2026-11', kind: 'Trial balance', title: 'Trial balance · November 2026 · v2 refresh', source: 'Accounting system (ERP)', receivedAt: '2026-12-04T16:00', size: 'Scheduled', status: 'Scheduled', steps: [{ label: 'Received', detail: 'Runs automatically on BD+4 at 4:00 PM', state: 'waiting' }] },
    ],
  };
  s = { ...s, runs: [...s.runs, ...historyRuns()].toSorted((a, b) => (a.startedAt < b.startedAt ? 1 : -1)) };
  // Earlier days' notices have been read.
  s = { ...s, notices: s.notices.map((n) => ({ ...n, read: true })) };
  s = at(s, DEMO_NOW);
  s = reminderSweep(s);
  return s;
}
