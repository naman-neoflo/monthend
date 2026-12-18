import { bdDate, bdOf, dateOf, holidaySet } from './calendar';
import { balancesOf, monthActivity } from './statements';
import type { Balances } from './statements';
import type { Account, ChecklistPoint, CloseState, CloseTask, Period, PointStatus, Team, TeamId, User } from './types';

export const SYSTEM_ID = 'system';

export function userById(state: CloseState, id: string): User | undefined {
  return state.users.find((u) => u.id === id);
}

export function nameOf(state: CloseState, id: string | undefined): string {
  if (!id) return '';
  if (id === SYSTEM_ID) return 'System';
  return userById(state, id)?.name ?? id;
}

export function firstName(state: CloseState, id: string | undefined): string {
  return nameOf(state, id).split(' ')[0] ?? '';
}

export function periodById(state: CloseState, id: string): Period | undefined {
  return state.periods.find((p) => p.id === id);
}

export function currentPeriod(state: CloseState): Period {
  const p = periodById(state, state.currentPeriodId) ?? state.periods[0];
  if (!p) throw new Error('No close period');
  return p;
}

export function holidays(state: CloseState): Set<string> {
  return holidaySet(state.holidays);
}

/** The business day the simulated clock is on, for a period. */
export function bdNow(state: CloseState, period: Period): number {
  return bdOf(period.monthEnd, dateOf(state.now), holidays(state));
}

export function dueDate(state: CloseState, period: Period, bd: number): string {
  return bdDate(period.monthEnd, Math.min(bd, 5), holidays(state));
}

/** "November 2026". */
export function periodLabel(period: Period): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[Number(period.monthEnd.slice(5, 7)) - 1] ?? ''} ${period.monthEnd.slice(0, 4)}`;
}

export function monthName(period: Period): string {
  return periodLabel(period).split(' ')[0] ?? '';
}

/** A point counts as done when Completed, or Not applicable with approval. */
export function pointDone(p: ChecklistPoint): boolean {
  return p.status === 'Completed' || (p.status === 'Not applicable' && p.naApprovedBy !== undefined);
}

/** Key controls and key estimates need a second sign-off after the checker. */
export function needsSecondSignoff(t: CloseTask): boolean {
  return t.keyControl || t.keyEstimate;
}

/** Who gives the second sign-off: the Controller, or the CFO when the Controller was the checker. */
export function secondSigner(state: CloseState, t: CloseTask): string {
  const controller = state.users.find((u) => u.role === 'Controller')?.id ?? 'mchen';
  const cfo = state.users.find((u) => u.role === 'CFO')?.id ?? 'dross';
  return t.checkerId === controller ? cfo : controller;
}

export function controllerId(state: CloseState): string {
  return state.users.find((u) => u.role === 'Controller')?.id ?? 'mchen';
}

export function cfoId(state: CloseState): string {
  return state.users.find((u) => u.role === 'CFO')?.id ?? 'dross';
}

/** Approved by the checker and, where needed, signed off at the second level. */
export function isApproved(t: CloseTask): boolean {
  if (t.review === 'Locked') return true;
  return t.review === 'Approved' && (!needsSecondSignoff(t) || t.secondSignoff !== undefined);
}

export function awaitingSecond(t: CloseTask): boolean {
  return t.review === 'Approved' && needsSecondSignoff(t) && t.secondSignoff === undefined;
}

export interface Counts {
  total: number;
  completed: number;
  inProcess: number;
  notStarted: number;
  na: number;
  naPending: number;
  done: number;
}

export function countPoints(points: readonly ChecklistPoint[]): Counts {
  const c: Counts = { total: 0, completed: 0, inProcess: 0, notStarted: 0, na: 0, naPending: 0, done: 0 };
  for (const p of points) {
    c.total += 1;
    if (p.status === 'Completed') c.completed += 1;
    else if (p.status === 'In process') c.inProcess += 1;
    else if (p.status === 'Not started') c.notStarted += 1;
    else {
      c.na += 1;
      if (p.naApprovedBy === undefined) c.naPending += 1;
    }
    if (pointDone(p)) c.done += 1;
  }
  return c;
}

/** Overall status of a task from its points. */
export function taskStatus(t: CloseTask): PointStatus {
  const c = countPoints(t.points);
  if (c.total > 0 && c.na === c.total) return 'Not applicable';
  if (c.completed + c.na === c.total) return 'Completed';
  if (c.completed > 0 || c.inProcess > 0) return 'In process';
  return 'Not started';
}

export function liveTasks(period: Period): CloseTask[] {
  return period.tasks.filter((t) => !t.removed);
}

export function allPoints(period: Period): ChecklistPoint[] {
  return liveTasks(period).flatMap((t) => t.points);
}

export function mainReleased(period: Period): boolean {
  return period.releases.some((r) => r.kind === 'main');
}

export function preReleased(period: Period): boolean {
  return period.releases.some((r) => r.kind === 'pre' || r.kind === 'main');
}

/** Points left on a task whose due day has passed: these are the overdue points. */
export function overduePoints(t: CloseTask, bd: number): number {
  if (t.dueBd >= bd || isApproved(t)) return 0;
  return t.points.filter((p) => !pointDone(p)).length;
}

export function isOverdue(t: CloseTask, bd: number): boolean {
  return overduePoints(t, bd) > 0;
}

/** Business days past due. */
export function daysLate(t: CloseTask, bd: number): number {
  return Math.max(0, bd - t.dueBd);
}

/** Escalated to the Controller one business day after the due day (end of day), to the CFO after two for key controls. */
export function escalation(state: CloseState, t: CloseTask, bd: number): 'none' | 'controller' | 'cfo' {
  if (!isOverdue(t, bd)) return 'none';
  const hour = Number(state.now.slice(11, 13));
  const late = bd - t.dueBd;
  const c = state.thresholds.escalateControllerDays;
  const f = state.thresholds.escalateCfoDays;
  if (t.keyControl && (late > f || (late === f && hour >= 8))) return 'cfo';
  if (late > c || (late === c && hour >= 17)) return 'controller';
  return 'none';
}

/** The task this one waits on, when that task is not approved yet. */
export function waitingOn(period: Period, t: CloseTask): CloseTask | undefined {
  if (!t.dependsOn) return undefined;
  const dep = period.tasks.find((x) => x.templateId === t.dependsOn && !x.removed);
  return dep && !isApproved(dep) ? dep : undefined;
}

export interface Totals extends Counts {
  overdue: number;
  escalatedToController: number;
  people: number;
  tasks: number;
}

export function periodTotals(state: CloseState, period: Period): Totals {
  const bd = bdNow(state, period);
  const tasks = liveTasks(period);
  const c = countPoints(tasks.flatMap((t) => t.points));
  const people = new Set(tasks.flatMap((t) => [t.makerId, t.checkerId]));
  return {
    ...c,
    overdue: tasks.reduce((s, t) => s + overduePoints(t, bd), 0),
    escalatedToController: tasks.filter((t) => escalation(state, t, bd) !== 'none').reduce((s, t) => s + overduePoints(t, bd), 0),
    people: people.size,
    tasks: tasks.length,
  };
}

export type TeamStatus = 'On track' | 'Behind' | 'Done';

export interface TeamRow {
  team: Team;
  done: number;
  total: number;
  overdue: number;
  dueSoFar: number;
  status: TeamStatus;
  reviewsWaiting: number;
}

/**
 * Team status rule: Behind when overdue points exist or done is more than
 * 10 points below the points due so far; Done when every task is approved.
 */
export function teamRows(state: CloseState, period: Period): TeamRow[] {
  const bd = bdNow(state, period);
  return state.teams.map((team) => {
    const tasks = liveTasks(period).filter((t) => t.team === team.id);
    const c = countPoints(tasks.flatMap((t) => t.points));
    const overdue = tasks.reduce((s, t) => s + overduePoints(t, bd), 0);
    const dueSoFar = tasks.filter((t) => t.dueBd <= bd).reduce((s, t) => s + t.points.length, 0);
    const allApproved = tasks.length > 0 && tasks.every(isApproved);
    const status: TeamStatus = allApproved ? 'Done' : overdue > 0 || c.done < dueSoFar - 10 ? 'Behind' : 'On track';
    return { team, done: c.done, total: c.total, overdue, dueSoFar, status, reviewsWaiting: tasks.filter((t) => t.review === 'Submitted for review').length };
  });
}

/** Manager of a team: decides its suggestions and sees its review queue. */
export function isManager(state: CloseState, userId: string): boolean {
  const u = userById(state, userId);
  return u?.role === 'Controller' || state.teams.some((t) => t.managerId === userId);
}

export function managedTeams(state: CloseState, userId: string): TeamId[] {
  const u = userById(state, userId);
  if (u?.role === 'Controller' || u?.role === 'CFO') return state.teams.map((t) => t.id);
  return state.teams.filter((t) => t.managerId === userId).map((t) => t.id);
}

/** Sees every task in the close (read access for audit and finance leadership). */
export function seesAll(u: User | undefined): boolean {
  return u?.role === 'Controller' || u?.role === 'CFO' || u?.role === 'Internal audit';
}

/**
 * The tasks a person can see. Before the main release, makers see only
 * the pre-close tasks released with the calendar (AT-09); external users
 * and IT see no tasks at all.
 */
export function visibleTasks(state: CloseState, period: Period, userId: string): CloseTask[] {
  const u = userById(state, userId);
  if (!u || u.role === 'External' || u.role === 'ERP / IT') return [];
  const tasks = liveTasks(period);
  if (seesAll(u)) return tasks;
  const released = tasks.filter((t) => (t.release === 'pre' ? preReleased(period) : mainReleased(period)));
  const teams = new Set<TeamId>([...u.teams, ...managedTeams(state, userId)]);
  return released.filter((t) => t.makerId === userId || t.checkerId === userId || teams.has(t.team) || backupFor(state, userId).includes(t.makerId));
}

/** People this user is the named backup for. */
export function backupFor(state: CloseState, userId: string): string[] {
  return state.users.filter((u) => u.backupId === userId).map((u) => u.id);
}

/** Tasks where the person is the maker (or the maker's backup). */
export function myTasks(state: CloseState, period: Period, userId: string): CloseTask[] {
  return visibleTasks(state, period, userId).filter((t) => t.makerId === userId);
}

export function reviewQueue(state: CloseState, period: Period, userId: string): CloseTask[] {
  return visibleTasks(state, period, userId).filter((t) => (t.checkerId === userId && t.review === 'Submitted for review') || (awaitingSecond(t) && secondSigner(state, t) === userId));
}

/** Points marked Not applicable that wait for this person's approval. */
export function naQueue(state: CloseState, period: Period, userId: string): { task: CloseTask; point: ChecklistPoint }[] {
  const out: { task: CloseTask; point: ChecklistPoint }[] = [];
  for (const t of liveTasks(period)) {
    const approver = t.keyControl ? controllerId(state) : t.checkerId;
    if (approver !== userId) continue;
    for (const p of t.points) if (p.status === 'Not applicable' && p.naApprovedBy === undefined) out.push({ task: t, point: p });
  }
  return out;
}

export function latestTb(period: Period) {
  return period.tbLoads.toReversed().find((l) => l.status === 'Validated');
}

/** Balances of the latest validated TB, the prior month-end and last month's activity. */
export function periodBalances(state: CloseState, period: Period): { current: Balances; prior: Balances; priorMonth: Balances; month: Balances } | undefined {
  const tb = latestTb(period);
  const erp = state.erp[period.id];
  if (!tb || !erp) return undefined;
  const current = balancesOf(tb.lines);
  return { current, prior: erp.prior, priorMonth: erp.priorMonth, month: monthActivity(state.accounts, current, erp.prior) };
}

/** Amount shown for an account on its statement: BS balance, or P&L activity for the month. */
export function accountAmount(state: CloseState, period: Period, a: Account | undefined): number | undefined {
  if (!a || a.kind === 'Memo') return undefined;
  const b = periodBalances(state, period);
  if (!b) return undefined;
  const v = a.kind === 'BS' ? (b.current[a.code] ?? 0) : (b.month[a.code] ?? 0);
  return a.normal === 'credit' ? -v : v;
}

export function accountOf(state: CloseState, code: string): Account | undefined {
  return state.accounts.find((a) => a.code === code);
}

export interface Gate {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  blockers: { taskId?: string; text: string; ownerId?: string }[];
}

/** Lock gates (step 6). The Lock button stays disabled until every gate passes and both sign-offs are in. */
export function lockGates(state: CloseState, period: Period): Gate[] {
  const tasks = liveTasks(period);
  const open = tasks.filter((t) => t.points.some((p) => !pointDone(p)));
  const unapproved = tasks.filter((t) => !isApproved(t));
  const pendingSug = period.suggestions.filter((s) => s.decision === 'Pending');
  const lastGood = latestTb(period)?.loadedAt ?? '';
  // A rejected TB stops blocking once a later TB has validated.
  const inbox = state.inbox.filter((i) => i.periodId === period.id && (i.status === 'Needs attention' || (i.status === 'Failed' && !(i.kind === 'Trial balance' && i.receivedAt <= lastGood))));
  const refresh = period.tbLoads.some((l) => l.source === 'ERP refresh' && l.status === 'Validated');
  const findings = state.findings.filter((f) => !f.resolved);
  const totals = countPoints(tasks.flatMap((t) => t.points));
  return [
    { id: 'points', label: 'Every point is Completed or approved Not applicable', passed: open.length === 0, detail: `${totals.done} of ${totals.total} points done`, blockers: open.map((t) => ({ taskId: t.id, text: `${t.account} ${t.title}: ${t.points.filter((p) => !pointDone(p)).length} open`, ownerId: t.makerId })) },
    { id: 'approved', label: 'Every account approved by its checker (and second sign-off)', passed: unapproved.length === 0, detail: `${tasks.length - unapproved.length} of ${tasks.length} accounts approved`, blockers: unapproved.map((t) => ({ taskId: t.id, text: `${t.account} ${t.title}: ${awaitingSecond(t) ? 'second sign-off' : t.review}`, ownerId: awaitingSecond(t) ? secondSigner(state, t) : t.checkerId })) },
    { id: 'suggestions', label: 'Every suggested point decided by a manager', passed: pendingSug.length === 0, detail: `${period.suggestions.length - pendingSug.length} of ${period.suggestions.length} decided`, blockers: pendingSug.map((s) => ({ text: `${s.account} ${s.title}`, ownerId: state.teams.find((t) => t.id === s.team)?.managerId ?? controllerId(state) })) },
    { id: 'inbox', label: 'No data inbox item needs attention', passed: inbox.length === 0, detail: inbox.length === 0 ? 'All files processed' : `${inbox.length} item(s) need attention`, blockers: inbox.map((i) => ({ text: `${i.title}: ${i.attention ?? i.status}`, ownerId: controllerId(state) })) },
    { id: 'refresh', label: 'TB refresh on BD+4 run and new flags routed', passed: refresh, detail: refresh ? 'Refresh validated' : 'Runs automatically on BD+4', blockers: refresh ? [] : [{ text: 'TB refresh has not run', ownerId: 'rcole' }] },
    { id: 'findings', label: 'Open findings resolved', passed: findings.length === 0, detail: `${state.findings.length - findings.length} of ${state.findings.length} resolved`, blockers: findings.map((f) => ({ text: f.text, ownerId: controllerId(state) })) },
  ];
}

export function gatesPass(state: CloseState, period: Period): boolean {
  return lockGates(state, period).every((g) => g.passed);
}

export function isLocked(period: Period): boolean {
  return period.status === 'Locked';
}

/** Forecast close day: today plus the open points at the recent pace, never before BD+5. */
export function forecast(state: CloseState, period: Period): { bd: number; likely: number } {
  const t = periodTotals(state, period);
  const bd = Math.max(1, bdNow(state, period));
  const pace = t.done / bd;
  const left = t.total - t.done;
  const days = pace > 0 ? Math.ceil(left / pace) : 9;
  const fbd = Math.max(5, bd + days - 1);
  const likely = Math.max(40, Math.min(95, 100 - t.overdue * 3 - Math.max(0, fbd - 5) * 20 - Math.round((left / Math.max(1, t.total)) * 20)));
  return { bd: fbd, likely };
}

export interface Kpis {
  closeDay: string;
  onTime: number;
  lateTasks: number;
  suggestionsAccepted: number;
  suggestions: number;
  postCloseAdjustments: number;
  reopenings: number;
}

export function kpis(state: CloseState, period: Period): Kpis {
  const tasks = liveTasks(period);
  const late = tasks.filter((t) => t.history.some((h) => h.kind === 'approve' && bdOf(period.monthEnd, dateOf(h.at), holidays(state)) > t.dueBd)).length;
  const lockBd = period.lockedAt ? bdOf(period.monthEnd, dateOf(period.lockedAt), holidays(state)) : bdNow(state, period);
  const accepted = period.suggestions.filter((s) => s.decision === 'Accepted' || s.decision === 'Edited').length;
  return {
    closeDay: `BD+${lockBd}`,
    onTime: tasks.length === 0 ? 0 : Math.round(((tasks.length - late) / tasks.length) * 100),
    lateTasks: late,
    suggestionsAccepted: accepted,
    suggestions: period.suggestions.length,
    postCloseAdjustments: period.postCloseAdjustments,
    reopenings: period.reopenings.length,
  };
}

export function teamName(state: CloseState, id: TeamId): string {
  return state.teams.find((t) => t.id === id)?.name ?? id;
}

/** Members of a team: makers working in it and its owner. */
export function teamMembers(state: CloseState, team: TeamId): string[] {
  return state.users.filter((u) => u.teams.includes(team) && u.role !== 'Controller' && u.role !== 'CFO').map((u) => u.id);
}

export function unreadCount(state: CloseState, userId: string): number {
  return state.notices.filter((n) => n.userId === userId && !n.read).length;
}

export interface Stage {
  label: string;
  detail: string;
  done: boolean;
}

/** Where the close is: Trial balance > Checks > Checklist > Teams at work > Final review > Lock. */
function clockTime(at: string): string {
  const h = Number(at.slice(11, 13));
  return `${h % 12 === 0 ? 12 : h % 12}:${at.slice(14, 16)} ${h < 12 ? 'AM' : 'PM'}`;
}

export function stages(state: CloseState, period: Period): { list: Stage[]; active: number } {
  const tb = period.tbLoads.find((l) => l.status === 'Validated');
  const tbBd = tb ? bdOf(period.monthEnd, dateOf(tb.loadedAt), holidays(state)) : undefined;
  const sugPoints = period.suggestions.reduce((n, s) => n + s.points.length, 0);
  const refresh = period.tbLoads.some((l) => l.source === 'ERP refresh' && l.status === 'Validated');
  const allDone = liveTasks(period).length > 0 && liveTasks(period).every(isApproved);
  const list: Stage[] = [
    { label: 'Trial balance', detail: tb ? `${tb.source === 'Manual upload' ? 'Uploaded' : 'Automatic'}, BD${tbBd !== undefined && tbBd >= 0 ? '+' : ''}${tbBd ?? ''} ${clockTime(tb.loadedAt)}` : 'Pulled from the ERP on BD+1', done: tb !== undefined },
    { label: 'Checks', detail: period.fallback ? 'AI unavailable: standard template only' : period.suggestions.length ? `Automatic, ${sugPoints} points suggested` : 'Runs after validation', done: period.suggestions.length > 0 || period.fallback === true },
    { label: 'Checklist', detail: mainReleased(period) ? 'Approved and released' : 'Managers approve, Controller releases', done: mainReleased(period) },
    { label: 'Teams at work', detail: 'Maker and checker', done: allDone },
    { label: 'Final review', detail: 'TB refresh, CFO approval', done: refresh && period.signoffs.some((s) => s.role === 'CFO') },
    { label: 'Lock', detail: period.lockedAt ? `Locked by Controller` : 'Controller', done: period.status === 'Locked' },
  ];
  const active = list.findIndex((s) => !s.done);
  return { list, active: active === -1 ? list.length : active };
}
