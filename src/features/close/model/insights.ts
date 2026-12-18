import { bdLabel } from './calendar';
import {
  accountOf,
  awaitingSecond,
  bdNow,
  controllerId,
  countPoints,
  daysLate,
  escalation,
  firstName,
  forecast,
  isApproved,
  moveCandidates,
  suggestionText,
  liveTasks,
  managedTeams,
  naQueue,
  nameOf,
  periodBalances,
  periodLabel,
  periodTotals,
  pointDone,
  reviewQueue,
  teamName,
  teamRows,
  userById,
} from './close';
import { monthActivity, netIncome } from './statements';
import type { CloseState, CloseTask, Period } from './types';

export type CardAction =
  | { kind: 'open'; label: string; taskId: string }
  | { kind: 'message'; label: string; taskId: string }
  | { kind: 'remind'; label: string; taskIds: string[] }
  | { kind: 'move'; label: string; taskIds: string[]; toId: string }
  | { kind: 'go'; label: string; to: 'review' | 'suggestions' | 'inbox' | 'settings' | 'final' | 'mytasks' | 'checklist'; taskId?: string };

export interface NeedCard {
  id: string;
  title: string;
  tag: { label: string; variant: 'warning' | 'error' | 'information' | 'success' };
  text: string;
  actions: CardAction[];
}

function lastMessage(t: CloseTask): string | undefined {
  return t.messages[t.messages.length - 1]?.body;
}

/**
 * "Things that need you today": the few items where this person's action
 * moves the close, each with the action itself. Built from the data only.
 */
export function needsYou(state: CloseState, period: Period, userId: string): NeedCard[] {
  const u = userById(state, userId);
  if (!u) return [];
  const bd = bdNow(state, period);
  const tasks = liveTasks(period);
  const cards: NeedCard[] = [];
  const isController = u.role === 'Controller';
  const teams = new Set(managedTeams(state, userId));
  const inScope = (t: CloseTask) => isController || u.role === 'CFO' || teams.has(t.team) || t.makerId === userId || t.checkerId === userId;

  // Suggested points due today that are still open, with what the maker is waiting on.
  // Ones blocked on another party lead; the rest follow the overdue work.
  const later: NeedCard[] = [];
  for (const t of tasks.filter((x) => inScope(x) && x.source === 'Suggested' && x.dueBd === bd && (x.review === 'Open' || x.review === 'Sent back') && x.messages.length > 0)) {
    const s = period.suggestions.find((x) => x.id === t.suggestionId);
    const msg = lastMessage(t) ?? '';
    (/waiting/i.test(msg) ? cards : later).push({
      id: `due-${t.id}`,
      title: s?.rule === 'intercompany' ? `Intercompany US-01 and UK-02 differ by $${Math.abs(s.amount).toLocaleString('en-US')}` : `${t.account} ${t.title}`,
      tag: { label: 'Due today', variant: 'warning' },
      text: `Due today. ${firstName(state, t.makerId)}: “${msg}”`,
      actions:
        t.makerId === userId
          ? [
              { kind: 'open', label: 'Open checklist', taskId: t.id },
              { kind: 'message', label: `Message ${firstName(state, t.checkerId)}`, taskId: t.id },
            ]
          : [
              { kind: 'message', label: `Message ${firstName(state, t.makerId)}`, taskId: t.id },
              { kind: 'open', label: 'Open task', taskId: t.id },
            ],
    });
  }

  // A team behind because its checker has a queue: offer to move reviews to someone free.
  if (isController) {
    for (const row of teamRows(state, period).filter((r) => r.status === 'Behind' && r.reviewsWaiting >= 3)) {
      const checker = state.teams.find((t) => t.id === row.team.id)?.managerId ?? '';
      const waiting = tasks.filter((t) => t.checkerId === checker && t.review === 'Submitted for review');
      const movable = waiting.filter((t) => t.team === row.team.id).slice(0, 2);
      const to = movable[0] ? (moveCandidates(state, period, movable[0])[0]?.id ?? '') : '';
      if (movable.length === 0 || !to || movable.some((t) => t.makerId === to)) continue;
      cards.push({
        id: `behind-${row.team.id}`,
        title: `${row.team.name} is about one day behind`,
        tag: { label: 'Risk to BD+5', variant: 'error' },
        text: `${firstName(state, checker)} has ${waiting.length} reviews waiting. Moving ${movable.length} reviews (${movable.map((t) => t.account).join(', ')}) to ${firstName(state, to)} keeps BD+5 on track.`,
        actions: [{ kind: 'move', label: `Move ${movable.length} tasks`, taskIds: movable.map((t) => t.id), toId: to }],
      });
    }
  }

  // Overdue work.
  for (const t of tasks.filter((x) => inScope(x) && x.dueBd < bd && (x.review === 'Open' || x.review === 'Sent back' || x.review === 'Reopened') && x.points.some((p) => !pointDone(p)))) {
    const c = countPoints(t.points);
    const esc = escalation(state, t, bd);
    const msg = lastMessage(t);
    cards.push({
      id: `late-${t.id}`,
      title: `${t.title} ${daysLate(t, bd) === 1 ? 'is 1 day late' : `is ${daysLate(t, bd)} days late`}`.replace(/^(\w)/, (m) => m.toUpperCase()),
      tag: { label: esc === 'none' ? 'Overdue' : (esc === 'controller' && isController) || (esc === 'cfo' && u.role === 'CFO') ? 'Escalated to you' : `Escalated to ${esc === 'cfo' ? 'CFO' : 'Controller'}`, variant: 'error' },
      text: `${teamName(state, t.team)}: ${c.done} of ${c.total} points done, due ${bdLabel(t.dueBd)}.${msg ? ` ${firstName(state, t.makerId)}: “${msg}”` : ''}`,
      // A maker is not reminded about their own work; they open it.
      actions:
        t.makerId === userId
          ? [{ kind: 'open', label: 'Open checklist', taskId: t.id }]
          : [
              { kind: 'remind', label: 'Send reminder', taskIds: [t.id] },
              { kind: 'open', label: 'Open task', taskId: t.id },
            ],
    });
  }

  cards.push(...later);

  // Reviews and second sign-offs.
  const queue = reviewQueue(state, period, userId);
  const seconds = queue.filter(awaitingSecond);
  const reviews = queue.filter((t) => !awaitingSecond(t));
  if (seconds.length > 0) {
    const first = seconds[0];
    cards.push({
      id: 'second',
      title: `${seconds.length} key ${seconds.length === 1 ? 'item waits' : 'items wait'} for your sign-off`,
      tag: { label: 'Sign-off', variant: 'information' },
      text: seconds.map((t) => `${t.account} ${t.title}`).join('; '),
      actions: [{ kind: 'go', label: 'Review', to: 'review', ...(first ? { taskId: first.id } : {}) }],
    });
  }
  if (reviews.length > 0) {
    const first = reviews[0];
    cards.push({
      id: 'reviews',
      title: `${reviews.length} ${reviews.length === 1 ? 'account is' : 'accounts are'} waiting for your review`,
      tag: { label: 'Review', variant: 'information' },
      text: reviews.slice(0, 4).map((t) => `${t.account} ${t.title} (${firstName(state, t.makerId)})`).join('; ') + (reviews.length > 4 ? ` and ${reviews.length - 4} more` : ''),
      actions: [{ kind: 'go', label: 'Start reviewing', to: 'review', ...(first ? { taskId: first.id } : {}) }],
    });
  }
  const na = naQueue(state, period, userId);
  if (na.length > 0) {
    const first = na[0];
    cards.push({ id: 'na', title: `${na.length} Not applicable ${na.length === 1 ? 'point waits' : 'points wait'} for your approval`, tag: { label: 'Approval', variant: 'information' }, text: na.map((x) => `${x.task.account}: ${x.point.naReason ?? ''}`).join('; '), actions: first ? [{ kind: 'open', label: 'Open task', taskId: first.task.id }] : [] });
  }
  const pendingSug = period.suggestions.filter((s) => s.decision === 'Pending' && (isController || teams.has(s.team)));
  if (pendingSug.length > 0) cards.push({ id: 'sug', title: `${suggestionText(pendingSug)} wait${pendingSug.length === 1 ? 's' : ''} for a decision`, tag: { label: 'Decide', variant: 'warning' }, text: 'Nothing is assigned until a manager accepts it.', actions: [{ kind: 'go', label: 'Review suggestions', to: 'suggestions' }] });
  if (isController) {
    const attention = state.inbox.filter((i) => i.periodId === period.id && i.status === 'Needs attention');
    for (const i of attention) cards.push({ id: `inbox-${i.id}`, title: `${i.title} needs attention`, tag: { label: 'Data inbox', variant: 'warning' }, text: `${i.attention ?? ''}. The file was held before processing.`, actions: [{ kind: 'go', label: i.fix?.label ?? 'Open inbox', to: 'inbox' }] });
  }
  const changes = state.changes.filter((c) => c.status === 'Pending' && c.approverId === userId);
  if (changes.length > 0) cards.push({ id: 'changes', title: `${changes.length} setting ${changes.length === 1 ? 'change waits' : 'changes wait'} for your approval`, tag: { label: 'Approval', variant: 'information' }, text: changes.map((c) => `${c.change}: ${c.oldValue} → ${c.newValue} (${nameOf(state, c.requestedBy)})`).join('; '), actions: [{ kind: 'go', label: 'Open change history', to: 'settings' }] });
  if (u.role === 'CFO' && period.signoffs.some((s) => s.role === 'Controller') && !period.signoffs.some((s) => s.role === 'CFO')) cards.push({ id: 'cfo-sign', title: `${periodLabel(period)} is ready for your approval`, tag: { label: 'Final approval', variant: 'information' }, text: 'All gates pass and the Controller has signed.', actions: [{ kind: 'go', label: 'Open final review', to: 'final' }] });
  return cards;
}

export interface Answer {
  text: string;
  rows: string[];
}

/**
 * "Ask about the close": answers from close data only, read-only. It never
 * changes anything; for anything it cannot answer it says what it can.
 */
export function answer(state: CloseState, period: Period, question: string): Answer {
  const q = question.toLowerCase();
  const t = periodTotals(state, period);
  const bd = bdNow(state, period);
  if (/behind|late|overdue|risk/.test(q)) {
    const behind = teamRows(state, period).filter((r) => r.status === 'Behind');
    const late = liveTasks(period).filter((x) => x.dueBd < bd && !isApproved(x) && x.points.some((p) => !pointDone(p)));
    return {
      text: behind.length ? `${behind.length} ${behind.length === 1 ? 'team is' : 'teams are'} behind; ${t.overdue} points are overdue.` : 'No team is behind.',
      rows: [...behind.map((r) => `${r.team.name}: ${r.done} of ${r.total} done${r.overdue ? `, ${r.overdue} overdue` : ''} · owner ${nameOf(state, r.team.ownerId)}`), ...late.map((x) => `${x.account} ${x.title}: due ${bdLabel(x.dueBd)}, ${nameOf(state, x.makerId)}`)],
    };
  }
  if (/variance|flux|threshold/.test(q)) {
    const flux = period.suggestions.filter((s) => s.rule === 'flux' || s.rule === 'fx-debt' || s.rule === 'recurring-low');
    return { text: `${flux.length} movements are above the $${(state.thresholds.fluxAmount / 1000).toFixed(0)}K and ${state.thresholds.fluxPercent}% threshold or flagged by a rule.`, rows: flux.map((s) => `${s.account} ${accountOf(state, s.account)?.name ?? ''}: ${s.comparison} · ${s.decision}`) };
  }
  if (/compare|last month|october|prior/.test(q)) {
    const b = periodBalances(state, period);
    if (!b) return { text: 'No trial balance is loaded for this period yet.', rows: [] };
    const month = monthActivity(state.accounts, b.current, b.prior);
    const ni = -Object.entries(month).reduce((s, [, v]) => s + v, 0);
    const prevNi = -Object.values(b.priorMonth).reduce((s, v) => s + v, 0);
    return {
      text: `Against last month: revenue ${money(rev(month))} vs ${money(rev(b.priorMonth))}; net income ${money(ni)} vs ${money(prevNi)}. Year-to-date net income ${money(netIncome(state.accounts, b.current))}.`,
      rows: period.suggestions.filter((s) => s.rule === 'flux').map((s) => `${s.account}: ${s.comparison}`),
    };
  }
  if (/review|waiting|approve/.test(q)) {
    const waiting = liveTasks(period).filter((x) => x.review === 'Submitted for review' || awaitingSecond(x));
    return { text: `${waiting.length} accounts wait for a checker or a second sign-off.`, rows: waiting.map((x) => `${x.account} ${x.title}: ${awaitingSecond(x) ? 'second sign-off' : nameOf(state, x.checkerId)}`) };
  }
  if (/lock|ready|done|finish/.test(q)) {
    const f = forecast(state, period);
    return { text: `${t.done} of ${t.total} points are done (${Math.round((t.done / Math.max(1, t.total)) * 100)}%). Forecast close ${bdLabel(f.bd)}, ${f.likely}% likely. ${period.status === 'Locked' ? 'The period is locked.' : 'See Final review for the lock gates.'}`, rows: [] };
  }
  if (/suggest|ai|rule/.test(q)) {
    return { text: `${suggestionText(period.suggestions)} from the TB checks; ${period.suggestions.filter((s) => s.decision === 'Accepted' || s.decision === 'Edited').length} accepted.`, rows: period.suggestions.map((s) => `${s.account}: ${s.title} · ${s.decision}`) };
  }
  return { text: `I answer from the close data only and change nothing. Try: who is behind, variances above threshold, compare with last month, what waits for review, are we ready to lock. Right now ${t.done} of ${t.total} points are done and ${t.overdue} are overdue (escalations go to ${nameOf(state, controllerId(state))}).`, rows: [] };
}

function rev(m: Record<string, number>): number {
  return -((m['4000'] ?? 0) + (m['4100'] ?? 0));
}

function money(n: number): string {
  const s = `$${(Math.abs(n) / 1000).toLocaleString('en-US', { maximumFractionDigits: 0 })}K`;
  return n < 0 ? `−${s}` : s;
}
