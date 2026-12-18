import { paths } from '@/shared/config/paths';

import { isCheckerRole, isMakerRole, taskLink } from './access';
import { addMinutes, bdLabel, bdOf, dateOf, stamp } from './calendar';
import {
  accountOf,
  awaitingSecond,
  bdNow,
  cfoId,
  closeCompanies,
  consolidated,
  controllerId,
  countPoints,
  escalation,
  firstName,
  gatesPass,
  holidays,
  isApproved,
  liveTasks,
  mainReleased,
  nameOf,
  needsSecondSignoff,
  periodById,
  periodLabel,
  pointDone,
  secondSigner,
  suggestionText,
  SYSTEM_ID,
  teamMembers,
  userById,
  waitingOn,
} from './close';
import { MANDATORY_EMAIL, nextId, notify, numberRuns, withAudit } from './records';
import { runRules } from './rules';
import { balancesOf } from './statements';
import { linesFrom, parseFile, unmappedAccounts, validateTb } from './tb';
import type { ParsedFile } from './tb';
import type {
  Account,
  ChangeApply,
  ChangeRequest,
  ChangeScope,
  ChatMessage,
  CloseState,
  CloseTask,
  Evidence,
  InboxItem,
  InboxStep,
  JobId,
  JobRun,
  NoticeEvent,
  Period,
  PointStatus,
  Result,
  Suggestion,
  TbLoad,
  TeamId,
  TbSource,
  TemplatePatch,
  TemplateTask,
  Thresholds,
} from './types';

const ok = (state: CloseState, info?: string): Result => (info ? { ok: true, state, info } : { ok: true, state });
const fail = (error: string): Result => ({ ok: false, error });

export function findTask(state: CloseState, taskId: string): { period: Period; task: CloseTask } | undefined {
  for (const period of state.periods) {
    const task = period.tasks.find((t) => t.id === taskId);
    if (task) return { period, task };
  }
  return undefined;
}

function setPeriod(state: CloseState, periodId: string, fn: (p: Period) => Period): CloseState {
  return { ...state, periods: state.periods.map((p) => (p.id === periodId ? fn(p) : p)) };
}

function setTask(state: CloseState, taskId: string, fn: (t: CloseTask) => CloseTask): CloseState {
  return { ...state, periods: state.periods.map((p) => (p.tasks.some((t) => t.id === taskId) ? { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? fn(t) : t)) } : p)) };
}

const link = (t: CloseTask) => taskLink(t.id);
const reviewLink = (t: CloseTask) => taskLink(t.id);
const label = (t: CloseTask) => `${t.account} ${t.title}`;

/** Maker, or the maker's named backup, may work the points. */
function canWork(state: CloseState, t: CloseTask, userId: string): boolean {
  return t.makerId === userId || userById(state, t.makerId)?.backupId === userId;
}

function frozen(period: Period): string | undefined {
  if (period.status === 'Locked') return `${periodLabel(period)} is locked. The checklist is frozen; the Controller must reopen the period with a reason first.`;
  return undefined;
}

// ---------------------------------------------------------------- points

export function setPointStatus(state: CloseState, userId: string, taskId: string, pointId: string, status: PointStatus, naReason?: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { period, task } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (!canWork(state, task, userId)) return fail(`Only the maker (${nameOf(state, task.makerId)}) or their backup can change these points.`);
  const dep = waitingOn(period, task);
  if (dep && status !== 'Not started') return fail(`Waiting on ${dep.templateId ?? dep.id}. This task opens when ${dep.templateId ?? dep.id} is approved.`);
  if (task.review === 'Submitted for review' || isApproved(task) || task.review === 'Approved') return fail('This account is with the checker. Ask them to send it back to make changes.');
  const point = task.points.find((p) => p.id === pointId);
  if (!point) return fail('Point not found.');
  if (status === 'Completed' && point.evidenceRequired && point.evidence.length === 0) return fail('This point needs evidence. Attach a file before marking it Completed.');
  if (status === 'Not applicable' && !(naReason ?? '').trim()) return fail('A reason is required to mark a point Not applicable.');
  let s = setTask(state, taskId, (t) => ({
    ...t,
    review: t.review === 'Sent back' || t.review === 'Reopened' ? 'Open' : t.review,
    points: t.points.map((p) => {
      if (p.id !== pointId) return p;
      const { naReason: _r, naApprovedBy: _a, ...rest } = p;
      return status === 'Not applicable' ? { ...rest, status, naReason: (naReason ?? '').trim() } : { ...rest, status };
    }),
  }));
  s = withAudit(s, userId, 'Checklist point', `${task.account} #${point.slNo}`, 'Status changed', point.status, status === 'Not applicable' ? `Not applicable: ${naReason ?? ''}` : status);
  if (status === 'Not applicable') {
    const approver = task.keyControl ? controllerId(s) : task.checkerId;
    s = notify(s, [approver], 'Not applicable', `Approve Not applicable on ${task.account}`, `${nameOf(s, userId)} marked "${point.text}" Not applicable: ${naReason ?? ''}${task.keyControl ? ' (key control: Controller approval needed)' : ''}`, link(task));
  }
  return ok(s);
}

export function approveNa(state: CloseState, userId: string, taskId: string, pointId: string, approve: boolean, comment?: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  const approver = task.keyControl ? controllerId(state) : task.checkerId;
  if (userId !== approver) return fail(task.keyControl ? 'This is a key control: only the Controller can approve Not applicable.' : `Only the checker (${nameOf(state, task.checkerId)}) can approve Not applicable.`);
  if (!approve && !(comment ?? '').trim()) return fail('Give a reason for rejecting Not applicable.');
  const point = task.points.find((p) => p.id === pointId);
  if (!point) return fail('Point not found.');
  let s = setTask(state, taskId, (t) => ({
    ...t,
    points: t.points.map((p) => {
      if (p.id !== pointId) return p;
      if (approve) return { ...p, naApprovedBy: userId };
      const { naReason: _r, naApprovedBy: _a, ...rest } = p;
      return { ...rest, status: 'Not started' };
    }),
    history: [...t.history, { kind: 'na_approve', userId, at: state.now, ...(comment ? { comment } : {}) }],
  }));
  s = withAudit(s, userId, 'Checklist point', `${task.account} #${point.slNo}`, approve ? 'Not applicable approved' : 'Not applicable rejected', point.naReason ?? '', comment ?? '');
  s = notify(s, [task.makerId], 'Not applicable', `Not applicable ${approve ? 'approved' : 'rejected'} on ${task.account}`, `${nameOf(s, userId)} ${approve ? 'approved' : 'rejected'} "${point.text}"${comment ? `: ${comment}` : ''}`, link(task));
  return ok(s);
}

export function addEvidence(state: CloseState, userId: string, taskId: string, pointId: string, file: { name: string; size: number; sha256: string; dataUrl?: string | undefined; mime?: string | undefined }): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (!canWork(state, task, userId)) return fail('Only the maker or their backup can attach evidence.');
  if (task.review === 'Submitted for review' || task.review === 'Approved') return fail('This account is with the checker.');
  const n = nextId(state, 'EV');
  const ev: Evidence = { id: n.id, name: file.name, size: file.size, uploadedBy: userId, at: state.now, sha256: file.sha256, dataUrl: file.dataUrl, mime: file.mime };
  let s = setTask(n.state, taskId, (t) => ({ ...t, points: t.points.map((p) => (p.id === pointId ? { ...p, evidence: [...p.evidence, ev], status: p.status === 'Not started' ? 'In process' : p.status } : p)) }));
  const point = task.points.find((p) => p.id === pointId);
  s = withAudit(s, userId, 'Evidence', `${task.account} #${point?.slNo ?? ''}`, 'File attached', '', `${file.name} (sha256 ${file.sha256.slice(0, 12)}…)`);
  return ok(s);
}

export function removeEvidence(state: CloseState, userId: string, taskId: string, pointId: string, evidenceId: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (!canWork(state, task, userId)) return fail('Only the maker or their backup can remove evidence.');
  if (task.review === 'Submitted for review' || task.review === 'Approved') return fail('This account is with the checker.');
  const point = task.points.find((p) => p.id === pointId);
  const ev = point?.evidence.find((e) => e.id === evidenceId);
  if (!point || !ev) return fail('File not found.');
  let s = setTask(state, taskId, (t) => ({
    ...t,
    points: t.points.map((p) => (p.id === pointId ? { ...p, evidence: p.evidence.filter((e) => e.id !== evidenceId), status: p.status === 'Completed' && p.evidenceRequired && p.evidence.length === 1 ? 'In process' : p.status } : p)),
  }));
  s = withAudit(s, userId, 'Evidence', `${task.account} #${point.slNo}`, 'File removed', ev.name, '');
  return ok(s);
}

/** A manager adds a point to an account's checklist (source Manager). */
export function addManagerPoint(state: CloseState, userId: string, taskId: string, text: string, reopenReason?: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  const u = userById(state, userId);
  const manager = state.teams.find((t) => t.id === task.team)?.managerId === userId || u?.role === 'Controller';
  if (!manager) return fail('Only the team manager or the Controller can add points.');
  if (!text.trim()) return fail('Write the point first.');
  // A-07: once a head is submitted or approved, only the Controller adds a point, and that reopens it with a reason.
  const withChecker = task.review === 'Submitted for review' || task.review === 'Approved';
  if (withChecker && u?.role !== 'Controller') return fail('This head is with the checker or approved. Only the Controller can add a point, which reopens it.');
  if (withChecker && !reopenReason?.trim()) return fail('Give a reason: adding a point reopens this head.');
  const n = nextId(state, 'PT');
  const slNo = Math.max(0, ...period.tasks.flatMap((t) => t.points.map((p) => p.slNo))) + 1;
  let s = setTask(n.state, taskId, (t) => ({
    ...t,
    review: t.review === 'Approved' || t.review === 'Submitted for review' ? 'Reopened' : t.review,
    points: [...t.points, { id: n.id, slNo, text: text.trim(), status: 'Not started', evidenceRequired: true, evidence: [] }],
    history: reopenReason ? [...t.history, { kind: 'reopen' as const, userId, at: state.now, comment: `Point added: ${reopenReason.trim()}` }] : t.history,
  }));
  s = setTask(s, taskId, (t) => {
    const { secondSignoff: _x, ...rest } = t;
    return rest;
  });
  s = withAudit(s, userId, 'Checklist point', `${task.account} #${slNo}`, 'Point added (Manager)', '', text.trim());
  s = notify(s, [task.makerId], 'Task assigned', `New point on ${task.account}`, `${nameOf(s, userId)} added: ${text.trim()}`, link(task));
  return ok(s);
}

// ---------------------------------------------------------------- review

export function submitTask(state: CloseState, userId: string, taskId: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (!canWork(state, task, userId)) return fail('Only the maker or their backup can submit.');
  if (task.review === 'Submitted for review' || task.review === 'Approved') return fail('Already with the checker.');
  const open = task.points.filter((p) => p.status !== 'Completed' && p.status !== 'Not applicable');
  if (open.length > 0) return fail(`Submit is available when every point is Completed or Not applicable (${open.length} open).`);
  let s = setTask(state, taskId, (t) => ({ ...t, review: 'Submitted for review', history: [...t.history, { kind: 'submit', userId, at: state.now }] }));
  s = withAudit(s, userId, 'Account', label(task), 'Submitted for review', task.review, 'Submitted for review');
  s = notify(s, [task.checkerId], 'Submitted for review', `${task.account} ${task.title} is ready for your review`, `${nameOf(s, userId)} submitted ${countPoints(task.points).total} points.`, reviewLink(task));
  return ok(s, `Sent to ${nameOf(s, task.checkerId)} for review.`);
}

export function approveTask(state: CloseState, userId: string, taskId: string, comment?: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (task.checkerId !== userId) return fail(`Only the checker (${nameOf(state, task.checkerId)}) can approve.`);
  if (task.makerId === userId) return fail('The maker cannot approve their own account.');
  if (task.review !== 'Submitted for review') return fail('Nothing to approve: the account has not been submitted.');
  let s = setTask(state, taskId, (t) => ({ ...t, review: 'Approved', history: [...t.history, { kind: 'approve', userId, at: state.now, ...(comment ? { comment } : {}) }] }));
  s = withAudit(s, userId, 'Account', label(task), 'Approved', 'Submitted for review', 'Approved');
  s = notify(s, [task.makerId], 'Approved', `${task.account} approved`, `${nameOf(s, userId)} approved ${task.title}.`, link(task));
  if (needsSecondSignoff(task)) {
    const who = secondSigner(s, task);
    s = notify(s, [who], 'Submitted for review', `Second sign-off needed: ${task.account} ${task.title}`, `${task.keyControl ? 'Key control' : 'Key estimate'} approved by ${nameOf(s, userId)}; it counts as Approved after your sign-off.`, reviewLink(task));
    return ok(s, `Approved. Waiting for ${nameOf(s, who)}'s second sign-off.`);
  }
  return ok(unblockDependents(s, period.id, task), 'Approved.');
}

function unblockDependents(state: CloseState, periodId: string, task: CloseTask): CloseState {
  const period = periodById(state, periodId);
  if (!period || !task.templateId) return state;
  let s = state;
  for (const t of liveTasks(period).filter((x) => x.dependsOn === task.templateId)) {
    s = notify(s, [t.makerId], 'Task assigned', `${t.templateId ?? t.id} can start`, `${task.templateId} is approved, so ${t.title} is open.`, link(t));
  }
  return s;
}

export function secondSignoff(state: CloseState, userId: string, taskId: string, comment?: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (!awaitingSecond(task)) return fail('No second sign-off is waiting on this account.');
  const who = secondSigner(state, task);
  if (who !== userId) return fail(`The second sign-off is ${nameOf(state, who)}'s.`);
  const note = comment?.trim();
  let s = setTask(state, taskId, (t) => ({ ...t, secondSignoff: { userId, at: state.now }, history: [...t.history, { kind: 'second_signoff', userId, at: state.now, ...(note ? { comment: note } : {}) }] }));
  s = withAudit(s, userId, 'Account', label(task), 'Second-level sign-off', 'Approved (checker)', note ? `Approved: ${note}` : 'Approved');
  s = notify(s, [task.makerId, task.checkerId], 'Approved', `${task.account} signed off`, `${nameOf(s, userId)} gave the second-level sign-off.`, link(task));
  return ok(unblockDependents(s, period.id, task), 'Signed off.');
}

export function sendBack(state: CloseState, userId: string, taskId: string, comment: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  const second = awaitingSecond(task) && secondSigner(state, task) === userId;
  if (task.checkerId !== userId && !second) return fail(`Only the checker (${nameOf(state, task.checkerId)}) can send back.`);
  if (task.review !== 'Submitted for review' && !second) return fail('Only a submitted account can be sent back.');
  if (!comment.trim()) return fail('A comment is required to send an account back.');
  let s = setTask(state, taskId, (t) => {
    const { secondSignoff: _x, ...rest } = t;
    return {
      ...rest,
      review: 'Sent back',
      points: t.points.map((p) => (p.status === 'Completed' ? { ...p, status: 'In process' } : p)),
      history: [...t.history, { kind: 'send_back', userId, at: state.now, comment: comment.trim() }],
    };
  });
  s = withAudit(s, userId, 'Account', label(task), 'Sent back', task.review, `Sent back: ${comment.trim()}`);
  s = notify(s, second ? [task.makerId, task.checkerId] : [task.makerId], 'Sent back', `${task.account} sent back${second ? ' at second sign-off' : ''}`, `${nameOf(s, userId)}: ${comment.trim()}`, link(task));
  return ok(s, `Sent back to ${nameOf(s, task.makerId)}.`);
}

/** Reassigns maker or checker; segregation of duties is checked every time (AT-14). */
export function reassign(state: CloseState, userId: string, taskId: string, role: 'maker' | 'checker', toId: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  const u = userById(state, userId);
  const isMgr = u?.role === 'Controller' || state.teams.find((t) => t.id === task.team)?.managerId === userId;
  if (!isMgr) return fail('Only the team manager or the Controller can reassign.');
  const maker = role === 'maker' ? toId : task.makerId;
  const checker = role === 'checker' ? toId : task.checkerId;
  if (maker === checker) return fail(`Segregation of duties: ${nameOf(state, toId)} cannot be maker and checker on the same account.`);
  const to = userById(state, toId);
  if (!to || !to.active || to.role === 'External' || to.role === 'ERP / IT') return fail('That person cannot prepare or approve close tasks.');
  if (role === 'checker' && !isCheckerRole(to)) return fail(`${to.name} does not hold a checker role. Reviews move only to a senior accountant.`);
  if (role === 'maker' && !isMakerRole(to)) return fail(`${to.name} cannot prepare checklist points.`);
  const old = role === 'maker' ? task.makerId : task.checkerId;
  let s = setTask(state, taskId, (t) => ({ ...t, makerId: maker, checkerId: checker, history: [...t.history, { kind: 'reassign', userId, at: state.now, comment: `${role} ${nameOf(state, old)} → ${nameOf(state, toId)}` }] }));
  s = withAudit(s, userId, 'Account', label(task), `${role === 'maker' ? 'Maker' : 'Checker'} reassigned`, nameOf(s, old), nameOf(s, toId));
  if (role === 'checker') s = notify(s, [old], 'Task assigned', `${task.account} ${task.title} moved to ${nameOf(s, toId)}`, `${nameOf(s, userId)} moved this review from you to ${nameOf(s, toId)}.`, reviewLink(task));
  s = notify(s, [toId], 'Task assigned', `You are now ${role} on ${task.account} ${task.title}`, `${nameOf(s, userId)} reassigned it from ${nameOf(s, old)}. Due ${bdLabel(task.dueBd)}.`, role === 'maker' ? link(task) : reviewLink(task));
  return ok(s, `${nameOf(s, toId)} is now the ${role}.`);
}

export function moveDue(state: CloseState, userId: string, taskId: string, dueBd: number, reason: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task, period } = found;
  const f = frozen(period);
  if (f) return fail(f);
  if (userById(state, userId)?.role !== 'Controller' && state.teams.find((t) => t.id === task.team)?.managerId !== userId) return fail('Only the team manager or the Controller can move a due day.');
  if (!reason.trim()) return fail('Give a reason for moving the due day.');
  let s = setTask(state, taskId, (t) => ({ ...t, dueBd }));
  s = withAudit(s, userId, 'Account', label(task), 'Due day moved', bdLabel(task.dueBd), `${bdLabel(dueBd)}: ${reason}`);
  s = notify(s, [task.makerId, task.checkerId], 'Task assigned', `${task.account} now due ${bdLabel(dueBd)}`, reason, link(task));
  return ok(s);
}

export function sendReminder(state: CloseState, userId: string, taskIds: readonly string[]): Result {
  let s = state;
  for (const id of taskIds) {
    const found = findTask(s, id);
    if (!found) continue;
    const t = found.task;
    s = notify(s, [t.makerId], 'Reminder', `Reminder: ${t.account} ${t.title}`, `${nameOf(s, userId)} sent a reminder. Due ${bdLabel(t.dueBd)}; ${t.points.filter((p) => !pointDone(p)).length} point(s) open.`, link(t), `manual-reminder:${t.id}:${s.now}`);
    s = withAudit(s, userId, 'Account', label(t), 'Reminder sent', '', nameOf(s, t.makerId));
  }
  return ok(s, taskIds.length === 1 ? 'Reminder sent.' : `${taskIds.length} reminders sent.`);
}

// ---------------------------------------------------------------- chat

/** Mentions are @Team names or people's first names. */
export function parseMentions(state: CloseState, body: string): { users: string[]; teams: TeamId[] } {
  const users: string[] = [];
  const teams: TeamId[] = [];
  for (const m of body.matchAll(/@([A-Za-z&.]+(?: [A-Za-z.]+)?)/g)) {
    const word = (m[1] ?? '').toLowerCase();
    const team = state.teams.find((t) => t.name.toLowerCase() === word || t.name.toLowerCase() === word.split(' ')[0] || t.id === word.split(' ')[0]);
    if (team) {
      teams.push(team.id);
      continue;
    }
    const u = state.users.find((x) => x.name.toLowerCase() === word || x.name.split(' ')[0]?.toLowerCase() === word.split(' ')[0]);
    if (u) users.push(u.id);
  }
  return { users, teams };
}

export function postMessage(state: CloseState, userId: string, taskId: string, body: string, attachment?: { name: string; size: number; sha256: string }): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  const { task } = found;
  if (!body.trim() && !attachment) return fail('Write a message or attach a file.');
  const n = nextId(state, 'MSG');
  const m = parseMentions(state, body);
  const msg: ChatMessage = { id: n.id, userId, at: state.now, body: body.trim(), mentions: [...m.users, ...m.teams], ...(attachment ? { attachment } : {}) };
  let s = setTask(n.state, taskId, (t) => ({ ...t, messages: [...t.messages, msg] }));
  s = withAudit(s, userId, 'Chat', task.account, 'Message posted', '', `${body.trim()}${attachment ? ` [${attachment.name}]` : ''}`);
  const recipients = new Set<string>([task.makerId, task.checkerId, ...m.users, ...m.teams.flatMap((t) => teamMembers(s, t))]);
  recipients.delete(userId);
  const who = m.teams.length ? `@${m.teams.map((t) => s.teams.find((x) => x.id === t)?.name ?? t).join(', @')}` : '';
  s = notify(s, [...recipients], 'Chat', `${nameOf(s, userId)} on ${task.account}${who ? ` (${who})` : ''}`, body.trim() || attachment?.name || '', link(task), `chat:${msg.id}`);
  return ok(s);
}

// ---------------------------------------------------------------- suggestions and release

function taskFromSuggestion(state: CloseState, period: Period, sug: Suggestion, idBase: string): CloseTask {
  const a = accountOf(state, sug.account);
  const slBase = Math.max(0, ...period.tasks.flatMap((t) => t.points.map((p) => p.slNo)));
  return {
    id: idBase,
    periodId: period.id,
    suggestionId: sug.id,
    source: 'Suggested',
    account: sug.account,
    team: sug.team,
    area: a?.area ?? sug.team,
    title: sug.title,
    description: sug.reason,
    makerId: sug.makerId,
    checkerId: sug.checkerId,
    dueBd: sug.dueBd,
    keyControl: false,
    keyEstimate: false,
    release: 'main',
    review: 'Open',
    evidenceNote: 'Support for the explanation',
    points: sug.points.map((text, i) => ({ id: `${idBase}-P${i + 1}`, slNo: slBase + i + 1, text, status: 'Not started', evidenceRequired: true, evidence: [] })),
    messages: [],
    history: [],
  };
}

/** Manager accepts, edits or rejects a suggested point. A rejection needs a reason (AT-08). */
export function decideSuggestion(state: CloseState, userId: string, periodId: string, sugId: string, decision: 'Accepted' | 'Edited' | 'Rejected', reason?: string, edit?: { title?: string; points?: string[]; makerId?: string; checkerId?: string; dueBd?: number }): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  const f = frozen(period);
  if (f) return fail(f);
  const sug = period.suggestions.find((x) => x.id === sugId);
  if (!sug) return fail('Suggestion not found.');
  if (sug.decision !== 'Pending') return fail('Already decided.');
  const u = userById(state, userId);
  const mgr = state.teams.find((t) => t.id === sug.team)?.managerId;
  if (u?.role !== 'Controller' && mgr !== userId) return fail(`Only the ${state.teams.find((t) => t.id === sug.team)?.name ?? ''} manager (${nameOf(state, mgr)}) or the Controller can decide this.`);
  if (decision === 'Rejected' && !(reason ?? '').trim()) return fail('A reason is required to reject a suggestion.');
  const maker = edit?.makerId ?? sug.makerId;
  const checker = edit?.checkerId ?? sug.checkerId;
  if (maker === checker) return fail('Segregation of duties: maker and checker must be different people.');
  const decided: Suggestion = {
    ...sug,
    ...(edit?.title ? { title: edit.title } : {}),
    ...(edit?.points ? { points: edit.points.filter((p) => p.trim()) } : {}),
    makerId: maker,
    checkerId: checker,
    ...(edit?.dueBd !== undefined ? { dueBd: edit.dueBd } : {}),
    decision,
    decidedBy: userId,
    decidedAt: state.now,
    ...(reason ? { decisionReason: reason.trim() } : {}),
  };
  let s = setPeriod(state, periodId, (p) => ({ ...p, suggestions: p.suggestions.map((x) => (x.id === sugId ? decided : x)) }));
  s = withAudit(s, userId, 'Suggestion', `${sug.account} ${sug.rule}`, decision, 'Pending', reason ? `${decision}: ${reason}` : decision);
  if (decision !== 'Rejected') {
    const n = nextId(s, 'T');
    const p2 = periodById(n.state, periodId);
    if (!p2) return fail('Period not found.');
    const task = taskFromSuggestion(n.state, p2, decided, n.id);
    s = setPeriod(n.state, periodId, (p) => ({ ...p, tasks: [...p.tasks, task] }));
    if (mainReleased(p2)) {
      s = setPeriod(s, periodId, (p) => ({ ...p, releases: [...p.releases, { kind: 'follow-up', at: s.now, by: userId, points: task.points.length, people: 2 }] }));
      s = notify(s, [task.makerId], 'Task assigned', `Follow-up point on ${task.account}`, `${task.title}. Due ${bdLabel(task.dueBd)}; checker ${nameOf(s, task.checkerId)}.`, link(task));
    }
  }
  return ok(s);
}

export function buildChecklist(state: CloseState, userId: string, periodId: string): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  const tb = period.tbLoads.toReversed().find((l) => l.status === 'Validated');
  let s = state;
  if (period.tasks.some((t) => t.source === 'Standard')) {
    if (!tb) return fail('Load and validate the trial balance first.');
    if (period.suggestions.length > 0 || period.fallback) return fail('The checklist is already built.');
    return suggestFromTb(s, periodId, tb);
  }
  const company = state.companies.find((c) => c.code === 'US-01');
  // Layer 1: every monthly template task that applies (AT-04). There are no quarterly or annual tasks in the template (AT-05).
  // Intercompany tasks (IC-01 to IC-06) are issued only when two or more companies are in the close (C-04).
  const multi = consolidated(s, period);
  const applies = (t: TemplateTask) => t.active && (t.team !== 'intercompany' || multi) && (t.applicability === 'all' || (t.applicability === 'public' ? s.isPublic : t.area === 'Inventory' ? (company?.inventory ?? false) : true));
  let sl = 0;
  const chosen = s.template.filter(applies);
  // GL-07 (A-12): one head per balance-sheet account that has no reconciliation task of its own.
  const covered = new Set(chosen.filter((t) => t.id !== 'GL-07').map((t) => t.account));
  const sweep = s.accounts.filter((a) => a.kind === 'BS' && !covered.has(a.code));
  const expanded: TemplateTask[] = chosen.flatMap((t) =>
    t.id !== 'GL-07' || sweep.length === 0
      ? [t]
      : sweep.map((a, i): TemplateTask => Object.assign({}, t, {
          id: i === 0 ? t.id : `${t.id}-${a.code}`,
          account: a.code,
          team: a.team,
          area: a.area,
          title: `Reconcile ${a.name.charAt(0).toLowerCase()}${a.name.slice(1)}`,
          description: `${a.code} ${a.name} has no reconciliation task of its own, so GL-07 reconciles it.`,
          makerId: a.makerId === a.checkerId ? t.makerId : a.makerId,
          checkerId: a.makerId === a.checkerId ? t.checkerId : a.checkerId,
          points: [`Reconcile ${a.name} to its supporting schedule`, 'Explain reconciling items and clear any older than 60 days', 'Sign the reconciliation'],
        })),
  );
  const tasks: CloseTask[] = expanded.map((t) => {
    return {
      id: `${periodId}-${t.id}`,
      periodId,
      templateId: t.id.startsWith('GL-07') ? 'GL-07' : t.id,
      source: 'Standard',
      account: t.account,
      team: t.team,
      area: t.area,
      title: t.title,
      description: t.description,
      makerId: t.makerId,
      checkerId: t.checkerId,
      dueBd: t.dueBd,
      keyControl: t.keyControl,
      keyEstimate: t.keyEstimate,
      dependsOn: t.dependsOn,
      release: t.dueBd <= 0 ? 'pre' : 'main',
      review: 'Open',
      evidenceNote: t.evidence,
      points: t.points.map((text, i) => ({ id: `${periodId}-${t.id}-P${i + 1}`, slNo: ++sl, text, status: 'Not started' as PointStatus, evidenceRequired: true, evidence: [] })),
      messages: [],
      history: [],
    };
  });
  s = setPeriod(s, periodId, (p) => ({ ...p, tasks, status: tb ? 'Checklist proposed' : p.status }));
  s = withAudit(s, userId, 'Checklist', periodLabel(period), 'Standard tasks issued', '', `${tasks.length} tasks, ${tasks.reduce((n, t) => n + t.points.length, 0)} points (template v${s.templateVersion.version})`);
  if (!tb) return ok(s, `${tasks.length} standard tasks issued. Suggested points follow once the TB is loaded.`);
  return suggestFromTb(s, periodId, tb, tasks.length);
}

function suggestFromTb(state: CloseState, periodId: string, tb: TbLoad, issued = 0): Result {
  let s = state;
  const period = periodById(s, periodId);
  if (!period) return fail('Period not found.');
  s = setPeriod(s, periodId, (p) => ({ ...p, status: p.status === 'Setup' || p.status === 'TB pending' ? 'Checklist proposed' : p.status }));
  const run = (job: JobId, lbl: string, result: JobRun['result'], output: string, ms: number) => {
    s = { ...s, runs: numberRuns([{ id: 'R-new', job, label: lbl, startedAt: s.now, durationMs: ms, result, output }, ...s.runs]) };
  };
  if (s.aiDown) {
    // R9: the AI did not answer; the standard template still goes out and the Controller is told.
    run('checks', 'TB checks and suggested points', 'Failed', 'AI service timed out after 60 s. Standard monthly template issued without suggestions.', 60_000);
    s = setPeriod(s, periodId, (p) => ({ ...p, fallback: true }));
    s = notify(s, [controllerId(s)], 'Checklist ready for approval', `${periodLabel(period)}: AI unavailable, standard checklist issued`, 'The AI timed out. The standard monthly template was issued with no suggested points; rules can be re-run later from Runs.', paths.checklist);
    s = withAudit(s, SYSTEM_ID, 'Checklist', periodLabel(period), 'AI fallback', '', 'Standard template issued without suggestions');
    return ok(s, 'AI unavailable: the standard template was issued.');
  }
  const erp = s.erp[periodId];
  const drafts = runRules({ accounts: s.accounts, rules: s.rules, thresholds: s.thresholds, current: balancesOf(tb.lines), prior: erp?.prior ?? {}, priorMonth: erp?.priorMonth ?? {}, history: s.history, headcount: s.headcount, openItems: s.openItems });
  const sugs: Suggestion[] = [];
  for (const [i, d] of drafts.entries()) sugs.push({ ...d, id: `${periodId}-S${i + 1}`, periodId, tbVersion: tb.version, decision: 'Pending', by: 'Rules + AI' });
  s = setPeriod(s, periodId, (p) => ({ ...p, suggestions: sugs }));
  run('checks', 'TB checks and suggested points', 'Succeeded', `${s.rules.filter((r) => r.enabled).length} rules on TB v${tb.version}: ${sugs.length} suggestions, ${sugs.reduce((n, x) => n + x.points.length, 0)} points proposed to managers.`, 41_000);
  s = stepInbox(s, periodId, 'Points suggested', `${sugs.reduce((n, x) => n + x.points.length, 0)} checklist points sent to ${new Set(sugs.map((x) => x.team)).size} managers`);
  s = withAudit(s, SYSTEM_ID, 'Suggestion', periodLabel(period), 'Points suggested', '', `${sugs.length} suggestions, ${sugs.reduce((n, x) => n + x.points.length, 0)} points`);
  const managers = [...new Set(sugs.map((x) => s.teams.find((t) => t.id === x.team)?.managerId ?? controllerId(s)))];
  s = notify(s, managers, 'Checklist ready for approval', `Suggested points for ${periodLabel(period)} are ready`, 'Accept, edit or reject each suggestion for your team before the Controller releases the checklist.', paths.suggestions);
  return ok(s, `${issued ? `${issued} standard tasks and ` : ''}${sugs.length} suggestions ready for managers.`);
}

/** Controller releases the checklist: pre-close tasks with the calendar at BD-3, the rest on BD+1 (AT-09). */
export function release(state: CloseState, userId: string, periodId: string, kind: 'pre' | 'main'): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  if (userById(state, userId)?.role !== 'Controller') return fail('Only the Controller releases the checklist.');
  if (period.tasks.length === 0) return fail('Build the checklist first.');
  if (period.releases.some((r) => r.kind === kind)) return fail('Already released.');
  if (kind === 'main') {
    const pending = period.suggestions.filter((x) => x.decision === 'Pending');
    if (pending.length > 0) return fail(`${suggestionText(pending)} still wait for a manager's decision.`);
  }
  const tasks = liveTasks(period).filter((t) => (kind === 'pre' ? t.release === 'pre' : true));
  // "Released to" counts the people with points to prepare (A-06); checkers are told too.
  const people = [...new Set(tasks.map((t) => t.makerId))];
  const told = [...new Set(tasks.flatMap((t) => [t.makerId, t.checkerId]))];
  const points = tasks.reduce((n, t) => n + t.points.length, 0);
  let s = setPeriod(state, periodId, (p) => ({ ...p, status: kind === 'main' ? 'In progress' : p.status, releases: [...p.releases, { kind, at: state.now, by: userId, points, people: people.length }] }));
  s = withAudit(s, userId, 'Checklist', periodLabel(period), kind === 'main' ? 'Checklist released' : 'Pre-close tasks released', '', `${points} points to ${people.length} people`);
  if (kind === 'main') s = stepInbox(s, periodId, 'Approved and released', `${points} checklist points released to ${people.length} people`);
  for (const pid of told) {
    const mine = tasks.filter((t) => t.makerId === pid);
    const reviews = tasks.filter((t) => t.checkerId === pid);
    s = notify(s, [pid], 'Task assigned', `${periodLabel(period)} checklist released`, `${mine.length} account(s) to prepare (${mine.reduce((n, t) => n + t.points.length, 0)} points) and ${reviews.length} to review.`, paths.myTasks, `release:${periodId}:${kind}`);
  }
  return ok(s, `${points} points released to ${people.length} people.`);
}

// ---------------------------------------------------------------- data inbox and TB

function addInbox(state: CloseState, item: Omit<InboxItem, 'id'>): { state: CloseState; id: string } {
  const n = nextId(state, 'IN');
  return { id: n.id, state: { ...n.state, inbox: [{ ...item, id: n.id }, ...n.state.inbox] } };
}

/** Marks a step done on the inbox item of the period's latest TB. */
function stepInbox(state: CloseState, periodId: string, stepLabel: InboxStep['label'], detail: string): CloseState {
  const item = state.inbox.find((i) => i.periodId === periodId && i.kind === 'Trial balance' && i.status === 'Processed');
  if (!item) return state;
  const step: InboxStep = { label: stepLabel, at: state.now, detail, state: 'done' };
  return { ...state, inbox: state.inbox.map((i) => (i.id === item.id ? { ...i, steps: [...i.steps.filter((x) => x.label !== stepLabel), step] } : i)) };
}

function addRun(state: CloseState, job: JobId, labelText: string, result: JobRun['result'], output: string, ms: number): CloseState {
  return { ...state, runs: numberRuns([{ id: 'R-new', job, label: labelText, startedAt: state.now, durationMs: ms, result, output }, ...state.runs]) };
}

/**
 * Receives a file into the inbox and processes it automatically (AT-32):
 * a TB is validated and, when it passes, kept as a new version; a schedule
 * with unmapped accounts is held until they are mapped.
 */
export function receiveFile(state: CloseState, userId: string, periodId: string, fileName: string, size: number, text: string, source: TbSource | 'Manual upload' = 'Manual upload'): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  const f = frozen(period);
  if (f) return fail(f);
  const parsed = parseFile(text);
  const sizeText = size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
  if (parsed.kind === 'tb') return loadTb(state, userId, periodId, parsed, source === 'Manual upload' ? 'Manual upload' : source, fileName, sizeText);
  if (parsed.kind === 'schedule') {
    const unmapped = unmappedAccounts(state.accounts, parsed.lines);
    const held = unmapped.length > 0;
    const r = addInbox(state, {
      periodId,
      kind: 'Intercompany schedule',
      title: fileName,
      source: `Upload by ${nameOf(state, userId)}`,
      receivedAt: state.now,
      size: sizeText,
      status: held ? 'Needs attention' : 'Processed',
      ...(held ? { fix: { label: `Map ${unmapped.length} accounts`, action: 'map' as const, accounts: [...new Set(unmapped.map((l) => l.account))] }, attention: `${unmapped.length} unmapped accounts` } : {}),
      steps: [
        { label: 'Received', at: state.now, detail: `${parsed.rows} rows`, state: 'done' },
        { label: 'Validated', at: state.now, detail: held ? `${unmapped.length} accounts not in the mapping` : 'All accounts mapped', state: held ? 'failed' : 'done' },
        { label: 'Checked', detail: held ? 'Waits for mapping' : 'Matched to intercompany', state: held ? 'waiting' : 'done' },
      ],
    });
    let s = withAudit(r.state, userId, 'Data inbox', fileName, 'File received', '', held ? 'Held: unmapped accounts' : 'Processed');
    s = addRun(s, 'import', `Import ${fileName}`, held ? 'Held' : 'Succeeded', held ? `${unmapped.length} unmapped accounts: ${unmapped.map((l) => l.account).join(', ')}` : `${parsed.rows} rows processed`, 2_400);
    if (held) s = notify(s, [controllerId(s), s.teams.find((x) => x.id === 'gl')?.ownerId ?? controllerId(s)], 'Validation failed', `${fileName} needs attention`, `${unmapped.length} accounts are not mapped. Map them in Settings and the file processes automatically.`, paths.dataInbox);
    return ok(s, held ? `Held: ${unmapped.length} accounts need mapping.` : 'Processed.');
  }
  const r = addInbox(state, { periodId, kind: 'Manual upload', title: fileName, source: `Upload by ${nameOf(state, userId)}`, receivedAt: state.now, size: sizeText, status: 'Processed', steps: [{ label: 'Received', at: state.now, detail: 'Filed as supporting document', state: 'done' }] });
  return ok(withAudit(r.state, userId, 'Data inbox', fileName, 'File received', '', 'Filed'), 'Filed as a supporting document.');
}

function loadTb(state: CloseState, userId: string, periodId: string, parsed: ParsedFile, source: TbSource, fileName: string, sizeText: string): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  const checks = validateTb(parsed, period.monthEnd, state.accounts, closeCompanies(state, period));
  const failed = checks.filter((c) => !c.passed);
  const onlyUnmapped = failed.length > 0 && failed.every((c) => c.id === 'mapped');
  const status: TbLoad['status'] = failed.length === 0 ? 'Validated' : onlyUnmapped ? 'Held' : 'Failed';
  const version = period.tbLoads.length + 1;
  const n = nextId(state, 'TB');
  const prevTb = period.tbLoads.toReversed().find((l) => l.status === 'Validated');
  const load: TbLoad = { id: n.id, periodId, version, source, loadedBy: userId, loadedAt: state.now, status, checks, accountCount: source === 'Manual upload' ? parsed.lines.length : state.erpAccountCount, lines: parsed.lines, ...(prevTb ? { note: `Replaces v${prevTb.version}` } : {}) };
  let s = setPeriod(n.state, periodId, (p) => ({ ...p, tbLoads: [...p.tbLoads, load], status: p.status === 'Setup' && status === 'Validated' ? 'TB pending' : p.status }));
  const unm = unmappedAccounts(s.accounts, parsed.lines);
  const r = addInbox(s, {
    periodId,
    kind: 'Trial balance',
    title: source === 'Manual upload' ? `${fileName} (v${version})` : `${fileName} · v${version}`,
    source: source === 'Manual upload' ? `Upload by ${nameOf(s, userId)}` : 'ERP connector',
    receivedAt: s.now,
    size: sizeText,
    status: status === 'Validated' ? 'Processed' : status === 'Held' ? 'Needs attention' : 'Failed',
    tbLoadId: load.id,
    ...(status === 'Failed' ? { attention: failed.map((c) => c.detail).join('; '), fix: { label: 'Upload a corrected file', action: 'reupload' as const } } : {}),
    ...(status === 'Held' ? { attention: `${unm.length} unmapped accounts`, fix: { label: `Map ${unm.length} accounts`, action: 'map' as const, accounts: [...new Set(unm.map((l) => l.account))] } } : {}),
    steps: [
      { label: 'Received', at: s.now, detail: `${load.accountCount.toLocaleString('en-US')} accounts`, state: 'done' },
      { label: 'Validated', at: s.now, detail: `${checks.length - failed.length} of ${checks.length} checks passed`, state: failed.length === 0 ? 'done' : 'failed' },
      { label: 'Checked', detail: status === 'Validated' ? 'Rules run on the new version' : 'Not run: validation must pass first', state: status === 'Validated' ? 'done' : 'waiting' },
    ],
  });
  s = r.state;
  s = withAudit(s, userId, 'Trial balance', `${periodLabel(period)} v${version}`, status === 'Validated' ? (prevTb ? 'TB reloaded' : 'TB loaded') : `TB ${status.toLowerCase()}`, prevTb ? `v${prevTb.version}` : '', `${source}; ${checks.length - failed.length}/${checks.length} checks passed`);
  s = addRun(s, 'validation', `Validate TB v${version}`, status === 'Validated' ? 'Succeeded' : status === 'Held' ? 'Held' : 'Failed', checks.map((c) => `${c.passed ? '✓' : '✗'} ${c.label}: ${c.detail}`).join('\n'), 3_100);
  const gl = 'pshah';
  if (status !== 'Validated') {
    s = notify(s, [gl, controllerId(s)], 'Validation failed', `TB v${version} failed validation`, failed.map((c) => c.detail).join('; ') + '. No checklist is built from a TB that fails.', paths.dataInbox);
    return ok(s, `TB v${version} ${status === 'Held' ? 'held' : 'failed'}: ${failed.map((c) => c.label).join(', ')}.`);
  }
  s = notify(s, [gl, controllerId(s)], 'TB loaded', `TB v${version} loaded and validated`, `${load.accountCount.toLocaleString('en-US')} accounts; ${checks.length} of ${checks.length} checks passed.`, paths.dataInbox);
  if (prevTb && period.tasks.length > 0) {
    // A reload: tell the owners of every account that moved, and propose follow-ups for new flags (AT-03, AT-23).
    const before = balancesOf(prevTb.lines);
    const after = balancesOf(parsed.lines);
    const changed = new Set(Object.keys({ ...before, ...after }).filter((k) => (before[k] ?? 0) !== (after[k] ?? 0)));
    const owners = liveTasks(period).filter((t) => changed.has(t.account));
    for (const t of owners) {
      const a = accountOf(s, t.account);
      const diff = (after[t.account] ?? 0) - (before[t.account] ?? 0);
      s = notify(s, [t.makerId, t.checkerId], 'TB refreshed', `${t.account} moved in TB v${version}`, `${a?.name ?? ''} changed by $${Math.abs(diff).toLocaleString('en-US')} against v${prevTb.version}.`, link(t), `tbmove:${load.id}:${t.account}`);
    }
    const erp = s.erp[periodId];
    const drafts = runRules({ accounts: s.accounts, rules: s.rules, thresholds: s.thresholds, current: after, prior: erp?.prior ?? {}, priorMonth: erp?.priorMonth ?? {}, history: s.history, headcount: s.headcount, openItems: s.openItems });
    const p = periodById(s, periodId);
    const known = new Set((p?.suggestions ?? []).map((x) => `${x.rule}:${x.account}`));
    const fresh = drafts.filter((d) => !known.has(`${d.rule}:${d.account}`));
    if (fresh.length > 0) {
      const base = p?.suggestions.length ?? 0;
      const sugs: Suggestion[] = fresh.map((d, i) => ({ ...d, id: `${periodId}-S${base + i + 1}`, periodId, tbVersion: version, decision: 'Pending', by: 'Rules + AI', dueBd: Math.max(d.dueBd, 5) }));
      s = setPeriod(s, periodId, (x) => ({ ...x, suggestions: [...x.suggestions, ...sugs] }));
      const mgrs = [...new Set(sugs.map((x) => s.teams.find((t) => t.id === x.team)?.managerId ?? controllerId(s)))];
      s = notify(s, mgrs, 'Checklist ready for approval', `TB v${version}: ${sugs.length} follow-up point(s) to decide`, sugs.map((x) => `${x.account}: ${x.comparison}`).join('; ') + '. Nothing is assigned until you approve.', paths.suggestions);
      s = withAudit(s, SYSTEM_ID, 'Suggestion', `TB v${version}`, 'Follow-up points suggested', '', sugs.map((x) => `${x.account} ${x.rule}`).join(', '));
    }
    return ok(s, `TB v${version} validated. ${owners.length} account owner(s) notified${fresh.length ? `; ${fresh.length} follow-up point(s) proposed to managers` : ''}.`);
  }
  return ok(s, `TB v${version} validated.`);
}

/** Pulls the TB from the (simulated) ERP: v1 for a period, or the BD+4 refresh. */
export function pullTb(state: CloseState, userId: string, periodId: string, refresh = false): Result {
  const period = periodById(state, periodId);
  const erp = state.erp[periodId];
  if (!period || !erp) return fail('No ERP extract for this period.');
  // A-02: a person pulls the TB only as the Controller; the scheduled jobs run as the system.
  if (userId !== SYSTEM_ID && userById(state, userId)?.role !== 'Controller') return fail('Only the Controller pulls the trial balance. ERP / IT can run the scheduled job.');
  const lines = linesFrom(state.accounts, refresh ? erp.refresh : erp.v1);
  const parsed: ParsedFile = { kind: 'tb', period: period.monthEnd, columnsOk: true, missing: [], lines, rows: lines.length };
  const cleared = refresh ? { ...state, inbox: state.inbox.filter((i) => !(i.periodId === periodId && i.status === 'Scheduled')) } : state;
  const r = loadTb(cleared, userId, periodId, parsed, refresh ? 'ERP refresh' : 'ERP pull', `Trial balance · ${periodLabel(period)}${refresh ? ' refresh' : ''}`, `${state.erpAccountCount.toLocaleString('en-US')} accounts`);
  if (!r.ok) return r;
  return { ...r, state: addRun(r.state, refresh ? 'tb-refresh' : 'tb-pull', refresh ? 'TB refresh (BD+4)' : 'TB pull from ERP', 'Succeeded', `${state.erpAccountCount.toLocaleString('en-US')} accounts extracted`, 18_000) };
}

/** Adds accounts to the mapping and re-processes anything held for them (AT-02). */
function withAccount(s: CloseState, acc: Account): CloseState {
  return { ...s, accounts: [...s.accounts, acc] };
}

function atTime(s: CloseState, now: string): CloseState {
  return { ...s, now };
}

export function mapAccounts(state: CloseState, userId: string, maps: readonly { code: string; name: string; company: string; team: Account['team']; makerId: string; checkerId: string; line: Account['line'] }[]): Result {
  if (maps.some((m) => m.makerId === m.checkerId)) return fail('Segregation of duties: maker and checker must differ on every account.');
  let s: CloseState = state;
  for (const m of maps) {
    const exists = s.accounts.some((a) => a.code === m.code);
    if (exists) continue;
    const team = s.teams.find((t) => t.id === m.team);
    const acc: Account = { code: m.code, name: m.name, company: m.company, kind: 'BS', line: m.line, team: m.team, area: team?.areas[0] ?? m.team, makerId: m.makerId, checkerId: m.checkerId, risk: 'Medium', keyControl: false, normal: m.code.startsWith('2') ? 'credit' : 'debit', reconciled: true, isNew: true };
    s = withAccount(s, acc);
    s = withAudit(s, userId, 'Account mapping', m.code, 'Account mapped', '', `${m.name} → ${team?.name ?? m.team}; maker ${nameOf(s, m.makerId)}, checker ${nameOf(s, m.checkerId)}`);
  }
  const codes = new Set(s.accounts.map((a) => a.code));
  let processed = 0;
  s = {
    ...s,
    inbox: s.inbox.map((i) => {
      if (i.status !== 'Needs attention' || i.fix?.action !== 'map') return i;
      if (!(i.fix.accounts ?? []).every((c) => codes.has(c))) return i;
      processed += 1;
      const { fix: _f, attention: _a, ...rest } = i;
      return { ...rest, status: 'Processed', steps: i.steps.map((st) => (st.state === 'done' ? st : { ...st, state: 'done', at: s.now, detail: st.label === 'Validated' ? 'All accounts mapped' : 'Processed automatically after mapping' })) };
    }),
  };
  if (processed > 0) s = addRun(s, 'import', 'Re-process held files', 'Succeeded', `${processed} held file(s) processed after mapping`, 1_900);
  return ok(s, processed > 0 ? `Mapped. ${processed} held file(s) processed automatically.` : 'Mapped.');
}

// ---------------------------------------------------------------- final review and lock

export function signoff(state: CloseState, userId: string, periodId: string): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  const u = userById(state, userId);
  if (u?.role !== 'Controller' && u?.role !== 'CFO') return fail('Only the Controller and the CFO sign off the close.');
  if (!gatesPass(state, period)) return fail('Every gate must pass before sign-off.');
  if (period.signoffs.some((x) => x.role === u.role)) return fail('Already signed.');
  if (u.role === 'CFO' && !period.signoffs.some((x) => x.role === 'Controller')) return fail('The Controller signs first.');
  let s = setPeriod(state, periodId, (p) => ({ ...p, status: 'Final review', signoffs: [...p.signoffs, { role: u.role === 'CFO' ? 'CFO' : 'Controller', userId, at: state.now }] }));
  s = withAudit(s, userId, 'Period', periodLabel(period), `${u.role} sign-off`, '', 'Signed');
  if (u.role === 'Controller') s = notify(s, [cfoId(s)], 'Checklist ready for approval', `${periodLabel(period)} is ready for your approval`, 'All gates pass and the Controller signed. Your approval lets the Controller lock the period.', paths.finalReview);
  else s = notify(s, [controllerId(s)], 'Approved', `CFO approved ${periodLabel(period)}`, 'You can lock the period now.', paths.finalReview);
  return ok(s);
}

export function lockPeriod(state: CloseState, userId: string, periodId: string): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  if (userById(state, userId)?.role !== 'Controller') return fail('Only the Controller locks the period.');
  if (!gatesPass(state, period)) return fail('Lock is disabled until every gate passes.');
  if (!period.signoffs.some((x) => x.role === 'CFO') || !period.signoffs.some((x) => x.role === 'Controller')) return fail('Both the Controller and the CFO must sign off first.');
  let s = setPeriod(state, periodId, (p) => ({ ...p, status: 'Locked', lockedAt: state.now, lockedBy: userId, erpLock: { requestedAt: state.now }, tasks: p.tasks.map((t) => ({ ...t, review: 'Locked' })), reopenings: p.reopenings.map((r) => (r.relockedAt ? r : { ...r, relockedAt: state.now })) }));
  s = withAudit(s, userId, 'Period', periodLabel(period), 'Period locked', period.status, 'Locked');
  s = withAudit(s, userId, 'Period', periodLabel(period), 'ERP period lock requested', '', 'Sent to ERP administrator');
  const everyone = [...new Set([...liveTasks(period).flatMap((t) => [t.makerId, t.checkerId]), cfoId(s), 'ogrant'])];
  s = notify(s, everyone, 'Close locked', `${periodLabel(period)} close is locked`, `Locked by ${nameOf(s, userId)} at ${stamp(s.now)}. The checklist is frozen and the evidence pack is ready.`, paths.finalReview);
  s = notify(s, ['mtorres'], 'Close locked', `Lock ${periodLabel(period)} in the ERP`, 'Close the period in the ERP and confirm here so the lock is recorded.', paths.finalReview);
  return ok(s, `${periodLabel(period)} is locked.`);
}

export function confirmErpLock(state: CloseState, userId: string, periodId: string): Result {
  const period = periodById(state, periodId);
  if (!period?.erpLock) return fail('No ERP lock has been requested.');
  if (userById(state, userId)?.role !== 'ERP / IT') return fail('The ERP administrator confirms the ERP lock.');
  let s = setPeriod(state, periodId, (p) => ({ ...p, erpLock: { requestedAt: p.erpLock?.requestedAt ?? state.now, confirmedBy: userId, confirmedAt: state.now } }));
  s = withAudit(s, userId, 'Period', periodLabel(period), 'ERP period lock confirmed', 'Requested', 'Locked in ERP');
  s = notify(s, [controllerId(s)], 'Close locked', `ERP lock confirmed for ${periodLabel(period)}`, `${nameOf(s, userId)} closed the period in the ERP.`, paths.finalReview);
  return ok(s, 'ERP lock recorded.');
}

/** Reopen after lock: Controller only, with a reason; the CFO is told (AT-26). */
export function reopen(state: CloseState, userId: string, periodId: string, reason: string): Result {
  const period = periodById(state, periodId);
  if (!period || period.status !== 'Locked') return fail('Only a locked period can be reopened.');
  if (userById(state, userId)?.role !== 'Controller') return fail('Only the Controller can approve a reopen.');
  if (!reason.trim()) return fail('A reason is required to reopen.');
  let s = setPeriod(state, periodId, (p) => ({
    ...p,
    status: 'Reopened',
    signoffs: [],
    postCloseAdjustments: p.postCloseAdjustments + 1,
    reopenings: [...p.reopenings, { at: state.now, by: userId, reason: reason.trim() }],
    tasks: p.tasks.map((t) => ({ ...t, review: 'Approved', history: [...t.history, { kind: 'reopen', userId, at: state.now, comment: reason.trim() }] })),
  }));
  s = withAudit(s, userId, 'Period', periodLabel(period), 'Period reopened', 'Locked', `Reopened: ${reason.trim()}`);
  s = notify(s, [cfoId(s), 'ogrant'], 'Reopened', `${periodLabel(period)} was reopened`, `${nameOf(s, userId)}: ${reason.trim()}`, paths.finalReview);
  return ok(s, 'Reopened. Changes are logged; sign-offs must be given again before re-locking.');
}

/** Reopens one account after a period reopen so its maker can change it. */
export function reopenTask(state: CloseState, userId: string, taskId: string, reason: string): Result {
  const found = findTask(state, taskId);
  if (!found) return fail('Task not found.');
  if (found.period.status !== 'Reopened') return fail('Reopen the period first.');
  if (userById(state, userId)?.role !== 'Controller') return fail('Only the Controller reopens an account.');
  if (!reason.trim()) return fail('A reason is required.');
  let s = setTask(state, taskId, (t) => {
    const { secondSignoff: _x, ...rest } = t;
    return { ...rest, review: 'Reopened' };
  });
  s = withAudit(s, userId, 'Account', label(found.task), 'Account reopened', 'Approved', reason.trim());
  s = notify(s, [found.task.makerId, found.task.checkerId], 'Reopened', `${found.task.account} reopened`, reason.trim(), link(found.task));
  return ok(s);
}

export function resolveFinding(state: CloseState, userId: string, findingId: string): Result {
  const f = state.findings.find((x) => x.id === findingId);
  if (!f) return fail('Finding not found.');
  let s: CloseState = { ...state, findings: state.findings.map((x) => (x.id === findingId ? { ...x, resolved: !x.resolved } : x)) };
  s = withAudit(s, userId, 'Finding', f.id, f.resolved ? 'Finding reopened' : 'Finding resolved', '', f.text);
  return ok(s);
}

/**
 * Demo shortcut: completes every open point with a demo evidence file, decides
 * pending suggestions, clears the inbox, runs the refresh and has every
 * checker and second signer approve, so lock can be shown in a minute.
 */
export function demoFinish(state: CloseState, userId: string, periodId: string): Result {
  const period = periodById(state, periodId);
  if (!period) return fail('Period not found.');
  if (userById(state, userId)?.role !== 'Controller') return fail('Switch to the Controller to use the demo shortcut.');
  let s = state;
  if (!period.tbLoads.some((l) => l.source === 'ERP refresh')) {
    const r = pullTb(s, SYSTEM_ID, periodId, true);
    if (r.ok) s = r.state;
  }
  const p0 = periodById(s, periodId);
  for (const sug of p0?.suggestions.filter((x) => x.decision === 'Pending') ?? []) {
    const r = decideSuggestion(s, userId, periodId, sug.id, 'Accepted');
    if (r.ok) s = r.state;
  }
  s = mapHeld(s, userId);
  s = { ...s, findings: s.findings.map((f) => ({ ...f, resolved: true })) };
  s = setPeriod(s, periodId, (p) => ({
    ...p,
    tasks: p.tasks.map((t) => {
      if (t.removed) return t;
      const points = t.points.map((pt) => {
        if (pointDone(pt)) return pt;
        if (pt.status === 'Not applicable') return { ...pt, naApprovedBy: t.keyControl ? controllerId(s) : t.checkerId };
        const ev = pt.evidence.length > 0 ? pt.evidence : [{ id: `${pt.id}-demo`, name: `${t.account}_support.pdf`, size: 48_000, uploadedBy: t.makerId, at: s.now, sha256: 'demo' }];
        return { ...pt, status: 'Completed' as PointStatus, evidence: ev };
      });
      const history = [...t.history];
      if (!isApproved(t)) {
        if (t.review !== 'Approved') history.push({ kind: 'submit', userId: t.makerId, at: s.now }, { kind: 'approve', userId: t.checkerId, at: s.now });
        if (needsSecondSignoff(t) && !t.secondSignoff) history.push({ kind: 'second_signoff', userId: secondSigner(s, t), at: s.now });
      }
      return { ...t, points, review: 'Approved', ...(needsSecondSignoff(t) ? { secondSignoff: t.secondSignoff ?? { userId: secondSigner(s, t), at: s.now } } : {}), history };
    }),
  }));
  s = withAudit(s, userId, 'Period', periodLabel(period), 'Demo: remaining points completed and approved', '', 'Demo shortcut');
  return ok(s, 'Demo: every point completed and approved. Sign off and lock on this screen.');
}

function mapHeld(state: CloseState, userId: string): CloseState {
  let s = state;
  for (const i of s.inbox.filter((x) => x.status === 'Needs attention' && x.fix?.action === 'map')) {
    const maps = (i.fix?.accounts ?? []).map((code) => ({ code, name: `UK-02 intercompany ${code}`, company: 'UK-02', team: 'intercompany' as const, makerId: 'akumar', checkerId: 'dkhoury', line: 'other-nca' as const }));
    const r = mapAccounts(s, userId, maps);
    if (r.ok) s = r.state;
  }
  s = { ...s, inbox: s.inbox.map((i) => (i.status === 'Failed' ? { ...i, status: 'Processed', attention: 'Superseded by a later file' } : i)) };
  return s;
}

// ---------------------------------------------------------------- jobs and clock

/** Reminders, due-today notices, overdue alerts and escalations for the clock's time (R22, AT-19). */
export function reminderSweep(state: CloseState): CloseState {
  let s = state;
  const hour = Number(s.now.slice(11, 13));
  for (const period of s.periods) {
    if (period.status === 'Locked' || !mainReleased(period)) continue;
    const bd = bdNow(s, period);
    for (const t of liveTasks(period)) {
      if (isApproved(t) || t.points.every(pointDone)) continue;
      const k = (e: string) => `${e}:${t.id}`;
      if (hour >= 8 && bd === t.dueBd - 1) s = notify(s, [t.makerId], 'Reminder', `Due tomorrow: ${t.account} ${t.title}`, `${bdLabel(t.dueBd)}; ${t.points.filter((p) => !pointDone(p)).length} point(s) open.`, link(t), k('reminder'));
      if (hour >= 8 && bd === t.dueBd) s = notify(s, [t.makerId], 'Due today', `Due today: ${t.account} ${t.title}`, `${t.points.filter((p) => !pointDone(p)).length} point(s) open.`, link(t), k('due'));
      if (hour >= 8 && bd > t.dueBd) s = notify(s, [t.makerId, t.checkerId], 'Overdue', `Overdue: ${t.account} ${t.title}`, `Was due ${bdLabel(t.dueBd)}; ${t.points.filter((p) => !pointDone(p)).length} point(s) open.`, link(t), k('overdue'));
      const esc = escalation(s, t, bd);
      if (esc !== 'none') s = notify(s, [controllerId(s)], 'Escalation', `Escalated: ${t.account} ${t.title}`, `${nameOf(s, t.makerId)}'s task was due ${bdLabel(t.dueBd)} and is still open.`, link(t), k('esc-controller'));
      if (esc === 'cfo') s = notify(s, [cfoId(s)], 'Escalation', `Key control escalated: ${t.account} ${t.title}`, `Due ${bdLabel(t.dueBd)}; ${t.points.filter((p) => !pointDone(p)).length} point(s) open. Owner ${nameOf(s, t.makerId)}.`, link(t), k('esc-cfo'));
    }
  }
  return s;
}

/** One summary email per person: what is pending and what was completed (R16, AT-20). */
export function dailySummary(state: CloseState): CloseState {
  let s = state;
  const period = periodById(s, s.currentPeriodId);
  if (!period) return s;
  const bd = bdNow(s, period);
  const people = [...new Set(liveTasks(period).flatMap((t) => [t.makerId, t.checkerId]))];
  for (const pid of people) {
    const mine = liveTasks(period).filter((t) => t.makerId === pid);
    const reviews = liveTasks(period).filter((t) => t.checkerId === pid && t.review === 'Submitted for review');
    const pending = mine.filter((t) => !t.points.every(pointDone));
    const done = mine.filter((t) => t.points.every(pointDone));
    const n = nextId(s, 'E');
    s = {
      ...n.state,
      emails: [
        ...n.state.emails,
        {
          id: n.id,
          userId: pid,
          at: s.now,
          kind: 'Daily summary',
          subject: `Your ${periodLabel(period)} close summary, ${bdLabel(bd)}`,
          lines: [
            `Pending (${pending.length}): ${pending.map((t) => `${t.account} ${t.title} (due ${bdLabel(t.dueBd)}${t.dueBd < bd ? ', overdue' : ''})`).join('; ') || 'none'}`,
            `Completed (${done.length}): ${done.map((t) => `${t.account} ${t.title}`).join('; ') || 'none'}`,
            `Reviews waiting for you (${reviews.length}): ${reviews.map((t) => `${t.account} ${t.title}`).join('; ') || 'none'}`,
          ],
        },
      ],
    };
  }
  return s;
}

const JOB_LABEL: Record<JobId, string> = {
  'tb-pull': 'TB pull from ERP',
  'tb-refresh': 'TB refresh (BD+4)',
  validation: 'TB validation',
  checks: 'TB checks and suggested points',
  'bank-feed': 'Bank statement feed',
  'daily-summary': 'Daily summary emails',
  reminders: 'Reminders and overdue alerts',
  escalation: 'Escalation check',
  import: 'File import',
  'evidence-pack': 'Evidence pack',
};

export function runJob(state: CloseState, userId: string, job: JobId): Result {
  const period = periodById(state, state.currentPeriodId);
  if (!period) return fail('Period not found.');
  if (job === 'tb-pull' || job === 'tb-refresh') {
    if (job === 'tb-refresh' && period.tbLoads.length === 0) return fail('Pull TB v1 first.');
    const role = userById(state, userId)?.role;
    if (role !== 'Controller' && role !== 'ERP / IT') return fail('Only the Controller or ERP / IT runs the trial balance jobs.');
    return pullTb(state, role === 'Controller' ? userId : SYSTEM_ID, period.id, job === 'tb-refresh');
  }
  if (job === 'checks') {
    if (period.tasks.length === 0) return buildChecklist(state, userId, period.id);
    return fail('Checks already ran for this period; a TB reload re-runs them.');
  }
  let s = state;
  let output = '';
  if (job === 'daily-summary') {
    const before = s.emails.length;
    s = dailySummary(s);
    output = `${s.emails.length - before} summary emails sent (one per person).`;
  } else if (job === 'reminders' || job === 'escalation') {
    const before = s.notices.length;
    s = reminderSweep(s);
    output = `${s.notices.length - before} notices sent.`;
  } else if (job === 'bank-feed') {
    const r = addInbox(s, { periodId: period.id, kind: 'Bank statements', title: `Bank statements ${dateOf(s.now)}`, source: 'Bank feed (SFTP)', receivedAt: s.now, size: '86 KB', status: 'Processed', steps: [{ label: 'Received', at: s.now, detail: '6 accounts', state: 'done' }, { label: 'Validated', at: s.now, detail: 'Balances agree to bank', state: 'done' }] });
    s = r.state;
    output = '6 bank accounts received.';
  } else {
    output = 'Done.';
  }
  s = addRun(s, job, JOB_LABEL[job], 'Succeeded', output, 1_200);
  s = withAudit(s, userId, 'Job', JOB_LABEL[job], 'Run now', '', output);
  return ok(s, output);
}

/**
 * Moves the simulated clock. Scheduled work that falls due on the way runs
 * as it would on the server: the BD+4 TB refresh at 4 PM, the daily summary
 * at 7 AM and the hourly reminder and escalation check.
 */
export function advanceClock(state: CloseState, userId: string, to: string): Result {
  if (to <= state.now) return fail('The clock only moves forward.');
  let s: CloseState = state;
  const period = periodById(s, s.currentPeriodId);
  let t = state.now;
  while (t < to) {
    const next = addMinutes(t, 60) < to ? addMinutes(t, 60) : to;
    s = atTime(s, next);
    const hour = Number(next.slice(11, 13));
    const crossed4pm = dateOf(next) !== dateOf(t) ? hour >= 16 : Number(t.slice(11, 13)) < 16 && hour >= 16;
    if (period && crossed4pm) {
      const bd = bdOf(period.monthEnd, dateOf(next), holidays(s));
      const p = periodById(s, period.id);
      if (bd === 4 && p && p.status !== 'Locked' && !p.tbLoads.some((l) => l.source === 'ERP refresh')) {
        const r = pullTb(atTime(s, `${dateOf(next)}T16:00`), SYSTEM_ID, period.id, true);
        if (r.ok) s = atTime(r.state, next);
      }
    }
    if (dateOf(next) !== dateOf(t) || (Number(t.slice(11, 13)) < 8 && hour >= 8)) {
      if (hour >= 8) {
        s = dailySummary(s);
        s = addRun(s, 'daily-summary', JOB_LABEL['daily-summary'], 'Succeeded', 'One summary email per person.', 900);
      }
    }
    s = reminderSweep(s);
    t = next;
  }
  s = withAudit(s, userId, 'Clock', 'Demo clock', 'Clock moved', state.now, to);
  return ok(s, `Clock moved to ${stamp(to)}.`);
}

// ---------------------------------------------------------------- notifications and preferences

export function setEmailPreference(state: CloseState, userId: string, event: NoticeEvent, on: boolean): Result {
  if (!on && MANDATORY_EMAIL.includes(event)) return fail(`${event} emails cannot be switched off.`);
  const prefs = state.preferences.some((p) => p.userId === userId) ? state.preferences : [...state.preferences, { userId, emailOff: [], extraInApp: [] }];
  const s = { ...state, preferences: prefs.map((p) => (p.userId === userId ? Object.assign({}, p, { emailOff: on ? p.emailOff.filter((e) => e !== event) : [...new Set([...p.emailOff, event])] }) : p)) };
  return ok(withAudit(s, userId, 'Notification settings', nameOf(s, userId), `Email ${on ? 'on' : 'off'}`, '', event));
}

export function toggleInAppExtra(state: CloseState, userId: string, extra: 'All chat on my teams' | 'Every status change on my accounts' | 'Suggestions for my team'): Result {
  const prefs = state.preferences.some((p) => p.userId === userId) ? state.preferences : [...state.preferences, { userId, emailOff: [], extraInApp: [] }];
  return ok({ ...state, preferences: prefs.map((p) => (p.userId === userId ? Object.assign({}, p, { extraInApp: p.extraInApp.includes(extra) ? p.extraInApp.filter((x) => x !== extra) : [...p.extraInApp, extra] }) : p)) });
}

export function markRead(state: CloseState, userId: string, noticeId?: string): CloseState {
  return { ...state, notices: state.notices.map((n) => (n.userId === userId && (!noticeId || n.id === noticeId) ? { ...n, read: true } : n)) };
}

// ---------------------------------------------------------------- change control (Settings)

/**
 * Settings and template changes wait for approval (R27, AT-30, AT-33).
 * The Controller approves; when the Controller asks, the CFO approves.
 * A key-control task cannot be deleted, and Internal Audit hears about any key-control change.
 */
export function requestChange(state: CloseState, userId: string, req: { object: string; change: string; oldValue: string; newValue: string; scope: ChangeScope; apply: ChangeApply }): Result {
  const u = userById(state, userId);
  if (!u || u.role === 'External' || u.role === 'Staff accountant' || u.role === 'Internal audit') return fail('Only managers, the Controller, the CFO and IT can request setting changes.');
  if (req.apply.kind === 'template-remove') {
    const tt = state.template.find((t) => t.id === (req.apply.kind === 'template-remove' ? req.apply.templateId : ''));
    if (tt?.keyControl) return fail(`${tt.id} is a key control and cannot be deleted from the template.`);
  }
  const approverId = u.role === 'Controller' ? cfoId(state) : controllerId(state);
  const n = nextId(state, 'CR');
  const cr: ChangeRequest = { id: n.id, at: state.now, object: req.object, change: req.change, oldValue: req.oldValue, newValue: req.newValue, scope: req.scope, requestedBy: userId, approverId, status: 'Pending', apply: req.apply };
  let s: CloseState = { ...n.state, changes: [cr, ...n.state.changes] };
  s = withAudit(s, userId, 'Change request', cr.id, 'Change requested', req.oldValue, `${req.change}: ${req.newValue}`);
  s = notify(s, [approverId], 'Change approval', `Approve: ${req.change}`, `${nameOf(s, userId)} asks to change ${req.object} from "${req.oldValue}" to "${req.newValue}" (${req.scope}).`, `${paths.settings}?tab=history`);
  const kc = req.apply.kind === 'template-edit' || req.apply.kind === 'template-add' ? state.template.find((t) => t.id === (req.apply.kind === 'template-edit' ? req.apply.templateId : req.apply.kind === 'template-add' ? req.apply.task.id : ''))?.keyControl || (req.apply.kind === 'template-add' && req.apply.task.keyControl) : false;
  if (kc) s = notify(s, ['ogrant'], 'Change approval', `Key control change requested: ${req.object}`, `${req.change}: ${req.newValue}`, `${paths.settings}?tab=history`);
  return ok(s, `Sent to ${nameOf(s, approverId)} for approval.`);
}

function applyPatch(t: TemplateTask, p: TemplatePatch): TemplateTask {
  return { ...t, ...p, version: t.version + 1 };
}

export function decideChange(state: CloseState, userId: string, changeId: string, approve: boolean, reason?: string): Result {
  const cr = state.changes.find((c) => c.id === changeId);
  if (!cr) return fail('Change not found.');
  if (cr.status !== 'Pending') return fail('Already decided.');
  if (cr.approverId !== userId) return fail(`${nameOf(state, cr.approverId)} approves this change.`);
  if (cr.requestedBy === userId) return fail('You cannot approve your own change.');
  if (!approve && !(reason ?? '').trim()) return fail('Give a reason for rejecting.');
  let s: CloseState = { ...state, changes: state.changes.map((c) => (c.id === changeId ? { ...c, status: approve ? 'Approved' : 'Rejected', decidedAt: state.now, ...(reason ? { reason } : {}) } : c)) };
  if (approve && cr.apply) {
    const a = cr.apply;
    if (a.kind === 'threshold') s = { ...s, thresholds: { ...s.thresholds, [a.key]: a.value } };
    if (a.kind === 'template-edit') s = { ...s, template: s.template.map((t) => (t.id === a.templateId ? applyPatch(t, a.patch) : t)), templateVersion: { version: s.templateVersion.version + 1, approvedAt: s.now, approvedBy: userId } };
    if (a.kind === 'template-add') s = { ...s, template: [...s.template, a.task], templateVersion: { version: s.templateVersion.version + 1, approvedAt: s.now, approvedBy: userId } };
    if (a.kind === 'template-remove') s = { ...s, template: s.template.map((t) => (t.id === a.templateId ? { ...t, active: false } : t)), templateVersion: { version: s.templateVersion.version + 1, approvedAt: s.now, approvedBy: userId } };
    if (a.kind === 'upload-backup') s = { ...s, uploads: s.uploads.map((u) => (u.id === a.uploadId ? { ...u, backupId: a.backupId } : u)) };
    if (cr.scope === 'This month only' && a.kind === 'template-edit') {
      s = { ...s, template: state.template };
      s = setPeriod(s, s.currentPeriodId, (p) => ({ ...p, tasks: p.tasks.map((t) => (t.templateId === a.templateId ? { ...t, ...(a.patch.title ? { title: a.patch.title } : {}), ...(a.patch.dueBd !== undefined ? { dueBd: a.patch.dueBd } : {}), ...(a.patch.makerId ? { makerId: a.patch.makerId } : {}), ...(a.patch.checkerId ? { checkerId: a.patch.checkerId } : {}) } : t)) }));
    }
  }
  s = withAudit(s, userId, 'Change request', cr.id, approve ? 'Change approved' : 'Change rejected', `${cr.change}: ${cr.oldValue}`, approve ? cr.newValue : `Rejected: ${reason ?? ''}`);
  s = notify(s, [cr.requestedBy], 'Change approval', `${approve ? 'Approved' : 'Rejected'}: ${cr.change}`, `${nameOf(s, userId)} ${approve ? 'approved' : 'rejected'} the change${reason ? `: ${reason}` : ''}.`, `${paths.settings}?tab=history`);
  return ok(s, approve ? 'Approved and applied.' : 'Rejected.');
}

export function thresholdChange(state: CloseState, userId: string, key: keyof Thresholds, value: number, labelText: string): Result {
  return requestChange(state, userId, { object: 'Thresholds', change: labelText, oldValue: String(state.thresholds[key]), newValue: String(value), scope: 'Setting', apply: { kind: 'threshold', key, value } });
}

export function toggleRule(state: CloseState, userId: string, ruleId: string): Result {
  if (userById(state, userId)?.role !== 'Controller') return fail('Only the Controller switches rules on or off.');
  const r = state.rules.find((x) => x.id === ruleId);
  if (!r) return fail('Rule not found.');
  let s: CloseState = { ...state, rules: state.rules.map((x) => (x.id === ruleId ? { ...x, enabled: !x.enabled } : x)) };
  s = withAudit(s, userId, 'Rule', r.name, r.enabled ? 'Rule switched off' : 'Rule switched on', r.enabled ? 'On' : 'Off', r.enabled ? 'Off' : 'On');
  const n = nextId(s, 'CR');
  s = { ...n.state, changes: [{ id: n.id, at: s.now, object: 'Rule', change: r.name, oldValue: r.enabled ? 'On' : 'Off', newValue: r.enabled ? 'Off' : 'On', scope: 'Setting', requestedBy: userId, approverId: userId, status: 'Approved', decidedAt: s.now }, ...n.state.changes] };
  return ok(s);
}

export function setAiDown(state: CloseState, userId: string, down: boolean): Result {
  const s = withAudit({ ...state, aiDown: down }, userId, 'Demo', 'AI service', down ? 'Simulate AI time-out' : 'AI service restored', '', '');
  return ok(s);
}

export function setCurrentPeriod(state: CloseState, periodId: string): CloseState {
  return periodById(state, periodId) ? { ...state, currentPeriodId: periodId } : state;
}

// ---------------------------------------------------------------- external sharing

/** Shares named evidence with an external user for a number of days (AT-31). */
export function share(state: CloseState, userId: string, externalId: string, items: readonly { taskId: string; evidenceId: string; name: string }[], days: number): Result {
  const u = userById(state, userId);
  if (u?.role !== 'Controller' && u?.role !== 'CFO') return fail('Only the Controller or the CFO shares with external users.');
  const ext = userById(state, externalId);
  if (ext?.role !== 'External') return fail('Choose an external user.');
  if (items.length === 0) return fail('Choose at least one document.');
  const expires = addMinutes(state.now, days * 24 * 60);
  let s = state;
  for (const it of items) {
    const n = nextId(s, 'SH');
    s = { ...n.state, shares: [...n.state.shares, { id: n.id, userId: externalId, taskId: it.taskId, evidenceId: it.evidenceId, name: it.name, sharedBy: userId, at: s.now, expires }] };
  }
  s = withAudit(s, userId, 'Share', ext.name, 'Documents shared', '', `${items.map((i) => i.name).join(', ')} until ${stamp(expires)}`);
  s = notify(s, [externalId], 'Shared with you', `${items.length} document(s) shared with you`, `${nameOf(s, userId)} shared ${items.map((i) => i.name).join(', ')}. Access ends ${stamp(expires)}. Sign in with MFA to view.`, paths.shared);
  return ok(s, `Shared with ${ext.name} until ${stamp(expires)}.`);
}

export function revokeShare(state: CloseState, userId: string, shareId: string): Result {
  const sh = state.shares.find((x) => x.id === shareId);
  if (!sh) return fail('Share not found.');
  let s: CloseState = { ...state, shares: state.shares.filter((x) => x.id !== shareId) };
  s = withAudit(s, userId, 'Share', nameOf(s, sh.userId), 'Access revoked', sh.name, '');
  return ok(s);
}

export function activeShares(state: CloseState, externalId: string) {
  return state.shares.filter((x) => x.userId === externalId && x.expires > state.now);
}

export function passMfa(state: CloseState, userId: string, code: string): Result {
  if (!/^\d{6}$/.test(code)) return fail('Enter the 6-digit code from your authenticator app.');
  return ok(withAudit({ ...state, mfaPassed: [...new Set([...state.mfaPassed, userId])] }, userId, 'Sign-in', nameOf(state, userId), 'MFA passed', '', 'Authenticator code'));
}

export function firstNameOf(state: CloseState, id: string): string {
  return firstName(state, id);
}
