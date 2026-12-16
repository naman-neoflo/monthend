import { dayLabel, formatLong, formatMonthYear, nextMonthEnd } from '@/shared/lib/workday';

import { asOfDate, currentCloseDay, periodKey, targetClose, taskDue } from './calendar';
import { afterStepChange, announceChanges, lockNotice, periodName, taskLabel } from './events';
import { handoffs, waitingMessage } from './handoff';
import { nextId } from './ids';
import { formatAmount } from './money';
import { notice } from './notices';
import { activePeriod, editPeriod, findStep, findTask, log, no, ok, setPeriod, withStep, withTask } from './plumbing';
import { buildPeriod, inScope, newStep, newTask } from './period';
import { canPrepareRecs, canReview, canWork, isController, resolveOwner, rolesOf, shortName, userById } from './people';
import { lockReadiness } from './readiness';
import { STEP_STATUS_LABEL, difference, isDone, recStatus, stepsOf } from './status';
import type {
  ClosureState,
  Comment,
  Ctx,
  Evidence,
  Holiday,
  LinkedType,
  Period,
  Reconciliation,
  Result,
  Step,
  StepStatus,
  StepTemplate,
  Task,
  TaskTemplate,
} from './types';

export { activePeriod, log };

function withRec(period: Period, account: string, fn: (r: Reconciliation) => Reconciliation): Period {
  return { ...period, recs: period.recs.map((r) => (r.accountNumber === account ? fn(r) : r)) };
}

/** A task's preparer and reviewer sign-off lapse whenever one of its steps changes. */
function clearTaskSignoff(t: Task): Task {
  return { ...t, preparerSignedBy: undefined, preparerSignedAt: undefined, reviewerSignedBy: undefined, reviewerSignedAt: undefined, submittedAt: undefined };
}

// Steps

/**
 * Changes a step's status. Complete and N/A record the preparer and date;
 * N/A needs a written reason; going back clears the sign-offs.
 */
export function setStepStatus(state: ClosureState, ctx: Ctx, ref: string, status: StepStatus, naReason?: string): Result {
  const refused = editPeriod(state, ctx, 'Step status', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const step = findStep(period, ref);
  const task = step ? findTask(period, step.taskRef) : undefined;
  if (!step || !task) return no(state, `Step ${ref} not found.`);
  const user = userById(state.users, ctx.by);
  if (!canWork(user, task)) return no(state, `Only the task's owner, its backup or the Controller can work step ${ref}.`);
  if (status === step.status) return ok(state);
  if (status === 'na' && !naReason?.trim()) return no(state, 'N/A needs a written reason.');
  if (ref === '6.6.2' && status === 'complete' && user?.role !== 'CFO') return no(state, 'Step 6.6.2 is the CFO approval: only the CFO can complete it.');
  if (status === 'in_progress' || status === 'complete') {
    const handoff = handoffs(period).get(task.ref);
    if (handoff?.state === 'waiting') {
      const message = waitingMessage(handoff.open);
      const logged = log(state, ctx, { action: 'Edit refused', itemType: 'Step', item: ref, newValue: `${message} (hand-off)` });
      return no(logged, `${message}. Only the Controller can let it start early (Start anyway).`);
    }
  }

  const next: Step =
    status === 'complete' || status === 'na'
      ? { ...step, status, preparerId: ctx.by, datePrepared: ctx.today, startedAt: step.startedAt, reviewerId: undefined, dateReviewed: undefined, naReason: status === 'na' ? naReason?.trim() : undefined }
      : status === 'in_progress'
        ? { ...step, status, preparerId: ctx.by, startedAt: ctx.today, datePrepared: undefined, reviewerId: undefined, dateReviewed: undefined, naReason: undefined }
        : { ...step, status, preparerId: undefined, startedAt: undefined, datePrepared: undefined, reviewerId: undefined, dateReviewed: undefined, naReason: undefined };

  let p = withStep(period, ref, () => next);
  p = withTask(p, task.ref, clearTaskSignoff);
  let s = setPeriod(state, p);
  s = log(s, ctx, {
    action: status === 'na' ? 'Step N/A' : status === 'complete' ? 'Preparer sign-off' : 'Status changed',
    itemType: 'Step',
    item: ref,
    oldValue: STEP_STATUS_LABEL[step.status],
    newValue: status === 'na' ? `N/A: ${naReason?.trim() ?? ''}` : STEP_STATUS_LABEL[status],
  });
  s = afterStepChange(state, s, ctx, task.ref, isDone(step.status) && !isDone(status));
  return ok(s);
}

/**
 * Reviewer sign-off on a step. Only after the step is Complete or N/A, only
 * by a reviewer role, and never by the step's preparer.
 */
export function reviewStep(state: ClosureState, ctx: Ctx, ref: string): Result {
  const refused = editPeriod(state, ctx, 'Reviewer sign-off', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const step = findStep(period, ref);
  if (!step) return no(state, `Step ${ref} not found.`);
  const user = userById(state.users, ctx.by);
  if (!isDone(step.status)) return no(state, `Step ${ref} must be Complete or N/A before review.`);
  if (step.preparerId === ctx.by) {
    const logged = log(state, ctx, { action: 'Review refused', itemType: 'Step', item: ref, newValue: 'Reviewer is the preparer (segregation of duties)' });
    return no(logged, 'You prepared this step, so you cannot review it. Another reviewer must sign.');
  }
  if (!canReview(user)) return no(state, 'Only the Controller, a reviewer or the CFO can sign as reviewer.');
  if (step.reviewerId) return no(state, `Step ${ref} is already reviewed.`);
  let s = setPeriod(state, withStep(period, ref, (x) => ({ ...x, reviewerId: ctx.by, dateReviewed: ctx.today })));
  s = log(s, ctx, { action: 'Reviewer sign-off', itemType: 'Step', item: ref, newValue: `Reviewed by ${shortName(state.users, ctx.by)}` });
  return ok(s);
}

export function clearReview(state: ClosureState, ctx: Ctx, ref: string): Result {
  const refused = editPeriod(state, ctx, 'Reviewer sign-off removed', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const step = findStep(period, ref);
  if (!step?.reviewerId) return ok(state);
  if (step.reviewerId !== ctx.by && !isController(userById(state.users, ctx.by))) return no(state, 'Only the reviewer or the Controller can remove a review.');
  let s = setPeriod(state, withStep(period, ref, (x) => ({ ...x, reviewerId: undefined, dateReviewed: undefined })));
  s = log(s, ctx, { action: 'Reviewer sign-off removed', itemType: 'Step', item: ref, oldValue: `Reviewed by ${shortName(state.users, step.reviewerId)}` });
  return ok(s);
}

export function setStepField(state: ClosureState, ctx: Ctx, ref: string, field: 'evidenceRef' | 'comments', value: string): Result {
  const refused = editPeriod(state, ctx, 'Step edit', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const step = findStep(period, ref);
  const task = step ? findTask(period, step.taskRef) : undefined;
  if (!step || !task) return no(state, `Step ${ref} not found.`);
  if (!canWork(userById(state.users, ctx.by), task)) return no(state, 'Only the task owner, backup or Controller can edit this step.');
  if (step[field] === value) return ok(state);
  let s = setPeriod(state, withStep(period, ref, (x) => ({ ...x, [field]: value })));
  s = log(s, ctx, { action: 'Edited', itemType: 'Step', item: `${ref} ${field === 'evidenceRef' ? 'evidence ref' : 'comments'}`, oldValue: step[field], newValue: value });
  return ok(s);
}

// Tasks

export function setTaskField(state: ClosureState, ctx: Ctx, ref: string, field: 'evidenceRef' | 'comments', value: string): Result {
  const refused = editPeriod(state, ctx, 'Task edit', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  if (!canWork(userById(state.users, ctx.by), task)) return no(state, 'Only the task owner, backup or Controller can edit this task.');
  if (task[field] === value) return ok(state);
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, [field]: value })));
  s = log(s, ctx, { action: 'Edited', itemType: 'Task', item: `${ref} ${field === 'evidenceRef' ? 'evidence ref' : 'comments'}`, oldValue: task[field], newValue: value });
  return ok(s);
}

export function reassignTask(state: ClosureState, ctx: Ctx, ref: string, ownerId: string, backupId: string, reviewerId: string): Result {
  const refused = editPeriod(state, ctx, 'Reassign', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  const user = userById(state.users, ctx.by);
  if (!isController(user) && ctx.by !== task.ownerId) return no(state, 'Only the Controller or the task owner can reassign it.');
  if (ownerId === reviewerId) return no(state, 'The reviewer must be a different person from the owner.');
  const name = (id: string) => shortName(state.users, id);
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, ownerId, backupId, reviewerId })));
  s = log(s, ctx, {
    action: 'Owner changed',
    itemType: 'Task',
    item: ref,
    oldValue: `${name(task.ownerId)} / ${name(task.backupId)} · reviewer ${name(task.reviewerId)}`,
    newValue: `${name(ownerId)} / ${name(backupId)} · reviewer ${name(reviewerId)}`,
  });
  const due = taskDue(period, task, state.holidays);
  s = notice(s, ctx, {
    code: 'N3',
    to: [ownerId, ...(backupId === task.backupId ? [] : [backupId])],
    taskRef: ref,
    key: ctx.at,
    title: `Assigned to you: ${ref}`,
    text: `${taskLabel(task)} is now yours${ownerId === task.ownerId ? ' as backup' : ''}, due ${formatLong(due)}. Assigned by ${name(ctx.by)}.`,
    link: `task:${ref}`,
  });
  if (ownerId !== task.ownerId)
    s = notice(s, ctx, { code: 'N3', to: [task.ownerId], taskRef: ref, key: `${ctx.at}:old`, title: `Moved to ${name(ownerId)}: ${ref}`, text: `${taskLabel(task)} moved from you to ${name(ownerId)}.`, link: `task:${ref}` });
  return ok(s);
}

/** The preparer signs the whole task once every step is Complete or N/A. */
export function signTaskAsPreparer(state: ClosureState, ctx: Ctx, ref: string): Result {
  const refused = editPeriod(state, ctx, 'Task preparer sign-off', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  const open = stepsOf(period, ref).filter((x) => !isDone(x.status)).length;
  if (open > 0) return no(state, `${open} step${open === 1 ? '' : 's'} still open.`);
  if (!canWork(userById(state.users, ctx.by), task)) return no(state, 'Only the task owner, backup or Controller can sign as preparer.');
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, preparerSignedBy: ctx.by, preparerSignedAt: ctx.today })));
  s = log(s, ctx, { action: 'Preparer sign-off', itemType: 'Task', item: ref, newValue: `Signed by ${shortName(state.users, ctx.by)}` });
  return ok(s);
}

/** Sends the task to its reviewer, who is notified. */
export function submitForReview(state: ClosureState, ctx: Ctx, ref: string): Result {
  const refused = editPeriod(state, ctx, 'Submit for review', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  if (!task.preparerSignedBy) return no(state, 'Sign off as preparer before submitting for review.');
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, submittedAt: ctx.at })));
  s = log(s, ctx, { action: 'Submitted for review', itemType: 'Task', item: ref, newValue: `To ${shortName(state.users, task.reviewerId)}` });
  s = notice(s, ctx, { code: 'N11', to: [task.reviewerId], taskRef: ref, key: ctx.at, title: `For your review: ${ref}`, text: `${shortName(state.users, ctx.by)} submitted ${taskLabel(task)} for your review.`, link: `task:${ref}` });
  return ok(s);
}

/** Reviewer sign-off on the task: after the preparer, and never by the preparer. */
export function signTaskAsReviewer(state: ClosureState, ctx: Ctx, ref: string): Result {
  const refused = editPeriod(state, ctx, 'Task reviewer sign-off', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  if (!task.preparerSignedBy) return no(state, 'The preparer has not signed this task yet.');
  if (task.preparerSignedBy === ctx.by) {
    const logged = log(state, ctx, { action: 'Review refused', itemType: 'Task', item: ref, newValue: 'Reviewer is the preparer (segregation of duties)' });
    return no(logged, 'You signed this task as preparer, so you cannot review it.');
  }
  if (!canReview(userById(state.users, ctx.by))) return no(state, 'Only the Controller, a reviewer or the CFO can sign as reviewer.');
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, reviewerSignedBy: ctx.by, reviewerSignedAt: ctx.today })));
  s = log(s, ctx, { action: 'Reviewer sign-off', itemType: 'Task', item: ref, newValue: `Reviewed by ${shortName(state.users, ctx.by)}` });
  s = notice(s, ctx, { code: 'N11', to: [task.ownerId, task.preparerSignedBy], taskRef: ref, key: ctx.at, title: `Reviewed: ${ref}`, text: `${shortName(state.users, ctx.by)} signed off ${taskLabel(task)} as reviewer.`, link: `task:${ref}` });
  s = afterStepChange(state, s, ctx, ref, false);
  return ok(s);
}

/** The reviewer sends a submitted task back to its preparer with a comment. */
export function returnTask(state: ClosureState, ctx: Ctx, ref: string, comment: string): Result {
  const refused = editPeriod(state, ctx, 'Return to preparer', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  if (!task.submittedAt || task.reviewerSignedBy) return no(state, `${ref} is not waiting for review.`);
  const user = userById(state.users, ctx.by);
  if (ctx.by !== task.reviewerId && !isController(user)) return no(state, 'Only the reviewer or the Controller can return a task.');
  if (!comment.trim()) return no(state, 'Say what needs fixing.');
  const preparer = task.preparerSignedBy ?? task.ownerId;
  const c: Comment = { id: nextId('c', ctx), linkedType: 'task', linkedId: ref, userId: ctx.by, text: `Returned: ${comment.trim()}`, mentions: [preparer], createdAt: ctx.at };
  let s = setPeriod(state, { ...withTask(period, ref, (t) => ({ ...t, submittedAt: undefined, preparerSignedBy: undefined, preparerSignedAt: undefined })), comments: [...period.comments, c] });
  s = log(s, ctx, { action: 'Returned by reviewer', itemType: 'Task', item: ref, newValue: comment.trim() });
  s = notice(s, ctx, { code: 'N12', to: [preparer], taskRef: ref, key: ctx.at, title: `Returned: ${ref}`, text: `${shortName(state.users, ctx.by)} returned ${taskLabel(task)}: ${comment.trim()}`, link: `task:${ref}` });
  return ok(s);
}

// Evidence and comments

export function folderFor(period: Period, area: string, root: string): string {
  return `${root}\\${periodKey(period.monthEnd)}\\${area}\\`;
}

export function addEvidence(
  state: ClosureState,
  ctx: Ctx,
  linkedType: LinkedType,
  linkedId: string,
  file: { name: string; size: number; blob?: Blob | undefined },
): Result {
  const refused = editPeriod(state, ctx, 'Evidence upload', linkedId);
  if (refused) return refused;
  const period = activePeriod(state);
  const user = userById(state.users, ctx.by);
  let area = 'Reconciliations';
  if (linkedType !== 'rec') {
    const taskRef = linkedType === 'step' ? findStep(period, linkedId)?.taskRef : linkedId;
    const task = taskRef ? findTask(period, taskRef) : undefined;
    if (!task) return no(state, `${linkedId} not found.`);
    if (!canWork(user, task)) return no(state, 'Only the task owner, backup or Controller can upload evidence here.');
    area = task.area;
  } else if (!canPrepareRecs(user)) return no(state, 'You cannot upload reconciliation support.');
  const evidence: Evidence = {
    id: nextId('ev', ctx),
    linkedType,
    linkedId,
    fileName: file.name,
    size: file.size,
    blob: file.blob,
    storagePath: folderFor(period, area, state.company.evidenceRootPath),
    uploadedBy: ctx.by,
    uploadedAt: ctx.at,
  };
  let p: Period = { ...period, evidence: [...period.evidence, evidence] };
  if (linkedType === 'step') p = withStep(p, linkedId, (x) => (x.evidenceRef ? x : { ...x, evidenceRef: file.name }));
  let s = setPeriod(state, p);
  s = log(s, ctx, { action: 'Evidence uploaded', itemType: linkedType === 'rec' ? 'Account' : linkedType === 'step' ? 'Step' : 'Task', item: linkedId, newValue: `${file.name} → ${evidence.storagePath}` });
  return ok(s);
}

export function removeEvidence(state: ClosureState, ctx: Ctx, id: string): Result {
  const period = activePeriod(state);
  const ev = period.evidence.find((e) => e.id === id);
  const refused = editPeriod(state, ctx, 'Evidence removed', ev?.linkedId ?? id);
  if (refused) return refused;
  if (!ev) return ok(state);
  if (ev.uploadedBy !== ctx.by && !isController(userById(state.users, ctx.by))) return no(state, 'Only the uploader or the Controller can remove evidence.');
  let s = setPeriod(state, { ...period, evidence: period.evidence.filter((e) => e.id !== id) });
  s = log(s, ctx, { action: 'Evidence removed', itemType: ev.linkedType === 'rec' ? 'Account' : 'Step', item: ev.linkedId, oldValue: ev.fileName });
  return ok(s);
}

/** @mentions are names written as @First or @First.Last. */
export function findMentions(text: string, users: ClosureState['users']): string[] {
  const words = text.match(/@[\w.]+/g) ?? [];
  const ids = words.flatMap((w) => {
    const key = w.slice(1).toLowerCase();
    return users.filter((u) => {
      const [first = '', last = ''] = u.name.toLowerCase().split(' ');
      return key === first || key === `${first}.${last}` || key === `${first.slice(0, 1)}.${last}` || key === last;
    });
  });
  return [...new Set(ids.map((u) => u.id))];
}

export function addComment(state: ClosureState, ctx: Ctx, linkedType: LinkedType, linkedId: string, text: string): Result {
  const refused = editPeriod(state, ctx, 'Comment', linkedId);
  if (refused) return refused;
  if (!text.trim()) return no(state, 'Write a comment first.');
  if (userById(state.users, ctx.by)?.role === 'Viewer') return no(state, 'Viewers cannot comment.');
  const period = activePeriod(state);
  const mentions = findMentions(text, state.users);
  const comment: Comment = { id: nextId('c', ctx), linkedType, linkedId, userId: ctx.by, text: text.trim(), mentions, createdAt: ctx.at };
  let s = setPeriod(state, { ...period, comments: [...period.comments, comment] });
  s = log(s, ctx, { action: 'Comment', itemType: linkedType === 'rec' ? 'Account' : 'Task', item: linkedId, newValue: text.trim() });
  const where = linkedType === 'rec' ? `account ${linkedId}` : linkedId;
  const link = linkedType === 'rec' ? `rec:${linkedId}` : `task:${linkedId}`;
  s = notice(s, ctx, {
    code: 'N14',
    to: mentions,
    taskRef: linkedType === 'rec' ? undefined : linkedId,
    key: comment.id,
    title: `Mentioned on ${where}`,
    text: `${shortName(state.users, ctx.by)} mentioned you on ${where}: ${text.trim()}`,
    link,
  });
  return ok(s);
}

// Reconciliations

/** Entering or changing the support balance restarts the sign-offs. */
export function setSupportBalance(state: ClosureState, ctx: Ctx, account: string, value: number | null): Result {
  const refused = editPeriod(state, ctx, 'Support balance', account);
  if (refused) return refused;
  if (!canPrepareRecs(userById(state.users, ctx.by))) return no(state, 'You cannot prepare reconciliations.');
  const period = activePeriod(state);
  const rec = period.recs.find((r) => r.accountNumber === account);
  if (!rec) return no(state, `Account ${account} not found.`);
  if (rec.supportBalance === value) return ok(state);
  let s = setPeriod(
    state,
    withRec(period, account, (r) => ({ ...r, supportBalance: value, ownerId: r.ownerId ?? ctx.by, preparerId: undefined, datePrepared: undefined, reviewerId: undefined, dateReviewed: undefined })),
  );
  const diff = difference({ glBalance: rec.glBalance, supportBalance: value });
  s = log(s, ctx, {
    action: 'Reconciliation updated',
    itemType: 'Account',
    item: account,
    oldValue: `Support ${rec.supportBalance === null ? '—' : formatAmount(rec.supportBalance)}`,
    newValue: `Support ${value === null ? '—' : formatAmount(value)}${diff === null ? '' : ` · difference ${formatAmount(diff)}`}`,
  });
  return ok(s);
}

export function setOpenItems(state: ClosureState, ctx: Ctx, account: string, text: string): Result {
  const refused = editPeriod(state, ctx, 'Open items', account);
  if (refused) return refused;
  if (!canPrepareRecs(userById(state.users, ctx.by))) return no(state, 'You cannot edit reconciliations.');
  const period = activePeriod(state);
  const rec = period.recs.find((r) => r.accountNumber === account);
  if (!rec || rec.openItems === text) return ok(state);
  let s = setPeriod(state, withRec(period, account, (r) => ({ ...r, openItems: text })));
  s = log(s, ctx, { action: 'Edited', itemType: 'Account', item: `${account} open items`, oldValue: rec.openItems, newValue: text });
  return ok(s);
}

export function signRecAsPreparer(state: ClosureState, ctx: Ctx, account: string): Result {
  const refused = editPeriod(state, ctx, 'Reconciliation preparer sign-off', account);
  if (refused) return refused;
  if (!canPrepareRecs(userById(state.users, ctx.by))) return no(state, 'You cannot prepare reconciliations.');
  const period = activePeriod(state);
  const rec = period.recs.find((r) => r.accountNumber === account);
  if (!rec) return no(state, `Account ${account} not found.`);
  if (rec.supportBalance === null) return no(state, 'Enter the support balance first.');
  if (recStatus(rec, state.company.materialityThreshold) === 'difference')
    return no(state, `The difference is above the ${formatAmount(state.company.materialityThreshold)} threshold. Resolve it before signing.`);
  let s = setPeriod(state, withRec(period, account, (r) => ({ ...r, ownerId: r.ownerId ?? ctx.by, preparerId: ctx.by, datePrepared: ctx.today })));
  s = log(s, ctx, { action: 'Preparer sign-off', itemType: 'Account', item: account, newValue: `Signed by ${shortName(state.users, ctx.by)}` });
  return ok(s);
}

export function signRecAsReviewer(state: ClosureState, ctx: Ctx, account: string): Result {
  const refused = editPeriod(state, ctx, 'Reconciliation reviewer sign-off', account);
  if (refused) return refused;
  const period = activePeriod(state);
  const rec = period.recs.find((r) => r.accountNumber === account);
  if (!rec) return no(state, `Account ${account} not found.`);
  if (!rec.preparerId) return no(state, 'The preparer has not signed this reconciliation yet.');
  if (rec.preparerId === ctx.by) {
    const logged = log(state, ctx, { action: 'Review refused', itemType: 'Account', item: account, newValue: 'Reviewer is the preparer (segregation of duties)' });
    return no(logged, 'You prepared this reconciliation, so you cannot review it.');
  }
  if (!canReview(userById(state.users, ctx.by))) return no(state, 'Only the Controller, a reviewer or the CFO can sign as reviewer.');
  let s = setPeriod(state, withRec(period, account, (r) => ({ ...r, reviewerId: ctx.by, dateReviewed: ctx.today })));
  s = log(s, ctx, { action: 'Reviewer sign-off', itemType: 'Account', item: account, newValue: `Reviewed by ${shortName(state.users, ctx.by)}` });
  return ok(lockNotice(state, s, ctx));
}

export interface TbLine {
  account: string;
  balance: number;
}

export interface TbImportResult {
  updated: string[];
  unchanged: string[];
  unknown: string[];
  missing: string[];
}

/**
 * Loads GL balances from a trial balance. An account whose balance moves
 * loses its sign-offs, because the reconciliation no longer ties.
 */
export function importTrialBalance(state: ClosureState, ctx: Ctx, lines: readonly TbLine[], fileName: string): Result & { summary?: TbImportResult } {
  const refused = editPeriod(state, ctx, 'Trial balance import', fileName);
  if (refused) return refused;
  if (!canPrepareRecs(userById(state.users, ctx.by))) return no(state, 'You cannot import a trial balance.');
  const period = activePeriod(state);
  const known = new Map(period.recs.map((r) => [r.accountNumber, r]));
  const seen = new Set<string>();
  const summary: TbImportResult = { updated: [], unchanged: [], unknown: [], missing: [] };
  const balances = new Map<string, number>();
  for (const l of lines) {
    if (!known.has(l.account)) summary.unknown.push(l.account);
    else balances.set(l.account, (balances.get(l.account) ?? 0) + l.balance);
  }
  const recs = period.recs.map((r) => {
    const b = balances.get(r.accountNumber);
    if (b === undefined) {
      summary.missing.push(r.accountNumber);
      return r;
    }
    seen.add(r.accountNumber);
    const rounded = Math.round(b * 100) / 100;
    if (rounded === r.glBalance) {
      summary.unchanged.push(r.accountNumber);
      return r;
    }
    summary.updated.push(r.accountNumber);
    return { ...r, glBalance: rounded, preparerId: undefined, datePrepared: undefined, reviewerId: undefined, dateReviewed: undefined };
  });
  let s = setPeriod(state, { ...period, recs });
  s = log(s, ctx, {
    action: 'Trial balance imported',
    itemType: 'Period',
    item: fileName,
    newValue: `${seen.size} accounts matched · ${summary.updated.length} changed · ${summary.unknown.length} not in the account list`,
  });
  return { ok: true, state: s, summary };
}

export function addAccount(state: ClosureState, ctx: Ctx, account: { number: string; name: string; category: string; source: string }): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can add accounts.');
  if (!/^\d{4}$/.test(account.number)) return no(state, 'Account numbers are four digits.');
  if (state.accounts.some((a) => a.number === account.number)) return no(state, `Account ${account.number} already exists.`);
  const period = activePeriod(state);
  let s: ClosureState = { ...state, accounts: [...state.accounts, account].toSorted((a, b) => a.number.localeCompare(b.number)) };
  if (period.status !== 'locked') s = setPeriod(s, { ...period, recs: [...period.recs, { accountNumber: account.number, glBalance: 0, supportBalance: null, openItems: '' }] });
  s = log(s, ctx, { action: 'Created', itemType: 'Account', item: account.number, newValue: `${account.name} (${account.category})` });
  return ok(s);
}

// Setup

export interface SetupInput {
  companyName: string;
  monthEnd: string;
  asOf: string | null;
  threshold: number;
  ownerId: string;
  isQuarterEnd: boolean;
  isYearEnd: boolean;
  /** Needed when the change moves a published date. */
  reason?: string | undefined;
}

export function saveSetup(state: ClosureState, ctx: Ctx, input: SetupInput): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can change the close setup.');
  const refused = editPeriod(state, ctx, 'Close setup', 'Setup');
  if (refused) return refused;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.monthEnd)) return no(state, 'Enter a month-end date.');
  if (!(input.threshold >= 0)) return no(state, 'The threshold must be zero or more.');
  const period = activePeriod(state);
  const changes: [string, string, string][] = [];
  if (state.company.name !== input.companyName) changes.push(['Company', state.company.name, input.companyName]);
  if (period.monthEnd !== input.monthEnd) changes.push(['Month-end date', period.monthEnd, input.monthEnd]);
  if (period.asOf !== input.asOf) changes.push(['Status as-of date', period.asOf ?? 'Today', input.asOf ?? 'Today']);
  if (state.company.materialityThreshold !== input.threshold) changes.push(['Materiality threshold', formatAmount(state.company.materialityThreshold), formatAmount(input.threshold)]);
  if (period.ownerId !== input.ownerId) changes.push(['Close owner', shortName(state.users, period.ownerId), shortName(state.users, input.ownerId)]);
  if (period.isQuarterEnd !== input.isQuarterEnd || period.isYearEnd !== input.isYearEnd)
    changes.push(['Quarter / year-end', `${period.isQuarterEnd ? 'Q' : '-'}${period.isYearEnd ? 'Y' : '-'}`, `${input.isQuarterEnd ? 'Q' : '-'}${input.isYearEnd ? 'Y' : '-'}`]);
  if (changes.length === 0) return ok(state);

  let p: Period = { ...period, monthEnd: input.monthEnd, asOf: input.asOf, ownerId: input.ownerId, isQuarterEnd: input.isQuarterEnd, isYearEnd: input.isYearEnd };
  if (period.isQuarterEnd !== input.isQuarterEnd || period.isYearEnd !== input.isYearEnd) p = syncScope(p, state);
  let s: ClosureState = { ...setPeriod(state, p), company: { ...state.company, name: input.companyName, materialityThreshold: input.threshold } };
  for (const [item, oldValue, newValue] of changes) s = log(s, ctx, { action: 'Setup changed', itemType: 'Setup', item, oldValue, newValue });
  return announced(state, s, ctx, input.reason);
}

/** Adds or removes the quarter-end / year-end tasks and steps to match the period's flags. */
function syncScope(period: Period, state: ClosureState): Period {
  const flags = { isQuarterEnd: period.isQuarterEnd, isYearEnd: period.isYearEnd };
  const wantTasks = state.taskTemplates.filter((t) => inScope(t.scope, flags));
  const wantRefs = new Set(wantTasks.map((t) => t.ref));
  const tasks = [
    ...period.tasks.filter((t) => wantRefs.has(t.ref)),
    ...wantTasks.filter((t) => !period.tasks.some((x) => x.ref === t.ref)).map((t) => newTask(t, state.roles, state.users)),
  ];
  const wantSteps = state.stepTemplates.filter((s) => wantRefs.has(s.taskRef) && inScope(s.scope, flags));
  const wantStepRefs = new Set(wantSteps.map((s) => s.ref));
  const steps = [...period.steps.filter((s) => wantStepRefs.has(s.ref)), ...wantSteps.filter((s) => !period.steps.some((x) => x.ref === s.ref)).map(newStep)];
  return { ...period, tasks, steps };
}

/** Sends the Dates changed / Task assigned notices a change after publishing needs, or refuses it without a reason. */
function announced(before: ClosureState, after: ClosureState, ctx: Ctx, reason: string | undefined): Result {
  const a = announceChanges(before, after, ctx, reason);
  return a.error ? no(before, a.error) : ok(a.state);
}

export function saveHoliday(state: ClosureState, ctx: Ctx, holiday: Holiday, replacing?: string, reason?: string): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can edit holidays.');
  const refused = editPeriod(state, ctx, 'Holiday', holiday.name);
  if (refused) return refused;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(holiday.date) || !holiday.name.trim()) return no(state, 'Enter a date and a name.');
  if (state.holidays.some((h) => h.date === holiday.date && h.date !== replacing)) return no(state, 'There is already a holiday on that date.');
  const old = replacing ? state.holidays.find((h) => h.date === replacing) : undefined;
  const holidays = [...state.holidays.filter((h) => h.date !== replacing), { date: holiday.date, name: holiday.name.trim() }].toSorted((a, b) => a.date.localeCompare(b.date));
  let s: ClosureState = { ...state, holidays };
  s = log(s, ctx, { action: old ? 'Holiday edited' : 'Holiday added', itemType: 'Holiday', item: holiday.name.trim(), oldValue: old ? `${old.date} ${old.name}` : '', newValue: holiday.date });
  return announced(state, s, ctx, reason);
}

export function deleteHoliday(state: ClosureState, ctx: Ctx, date: string, reason?: string): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can edit holidays.');
  const refused = editPeriod(state, ctx, 'Holiday', date);
  if (refused) return refused;
  const old = state.holidays.find((h) => h.date === date);
  if (!old) return ok(state);
  let s: ClosureState = { ...state, holidays: state.holidays.filter((h) => h.date !== date) };
  s = log(s, ctx, { action: 'Holiday deleted', itemType: 'Holiday', item: old.name, oldValue: date });
  return announced(state, s, ctx, reason);
}

/**
 * Maps an owner role to people. Open tasks in the open period that the
 * role's old person held move to the new one.
 */
export function setRoleAssignment(state: ClosureState, ctx: Ctx, role: string, primaryId: string, backupId: string, reason?: string): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can change owners.');
  const refused = editPeriod(state, ctx, 'Owner mapping', role);
  if (refused) return refused;
  if (primaryId === backupId) return no(state, 'The backup must be a different person.');
  const old = state.roles.find((r) => r.role === role);
  if (!old) return no(state, `Role ${role} not found.`);
  const roles = state.roles.map((r) => (r.role === role ? { ...r, primaryId, backupId } : r));
  const period = activePeriod(state);
  const tasks = period.tasks.map((t) => {
    if (!rolesOf(t.owner).includes(role)) return t;
    const before = resolveOwner(t.owner, state.roles);
    const after = resolveOwner(t.owner, roles);
    const done = stepsOf(period, t.ref).every((x) => isDone(x.status));
    if (done) return t;
    return {
      ...t,
      ownerId: t.ownerId === before.ownerId ? after.ownerId : t.ownerId,
      backupId: t.backupId === before.backupId ? after.backupId : t.backupId,
    };
  });
  let s: ClosureState = setPeriod({ ...state, roles }, { ...period, tasks });
  s = log(s, ctx, {
    action: 'Owner changed',
    itemType: 'Role',
    item: role,
    oldValue: `${shortName(state.users, old.primaryId)} / ${shortName(state.users, old.backupId)}`,
    newValue: `${shortName(state.users, primaryId)} / ${shortName(state.users, backupId)}`,
  });
  return announced(state, s, ctx, reason);
}

// Lock, unlock and roll forward

export function lockPeriod(state: ClosureState, ctx: Ctx): Result {
  const period = activePeriod(state);
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can lock a period.');
  if (period.status === 'locked') return no(state, 'This period is already locked.');
  const readiness = lockReadiness(state, period);
  if (!readiness.ready) {
    const logged = log(state, ctx, { action: 'Lock refused', itemType: 'Period', item: formatMonthYear(period.monthEnd), newValue: readiness.blockers.join('; ') });
    return no(logged, `Cannot lock yet: ${readiness.blockers.join('; ')}.`);
  }
  let s = setPeriod(state, { ...period, status: 'locked', lockedBy: ctx.by, lockedAt: ctx.at });
  s = log(s, ctx, { action: 'Locked', itemType: 'Period', item: formatMonthYear(period.monthEnd), oldValue: 'Published', newValue: 'Locked' });
  s = notice(s, ctx, {
    code: 'N15',
    to: [...new Set([...period.tasks.map((t) => t.ownerId), ...state.users.filter((u) => u.role === 'CFO').map((u) => u.id)])],
    title: `${periodName(period)} is locked`,
    text: `${periodName(period)} is locked. Every task, reconciliation and sign-off is now read-only.`,
    link: 'archive',
    period: { ...period, status: 'locked' },
  });
  return ok(s);
}

export function unlockPeriod(state: ClosureState, ctx: Ctx, reason: string): Result {
  const period = activePeriod(state);
  if (!isController(userById(state.users, ctx.by))) {
    const logged = log(state, ctx, { action: 'Unlock refused', itemType: 'Period', item: formatMonthYear(period.monthEnd), newValue: 'Only the Controller can unlock' });
    return no(logged, 'Only the Controller can unlock a period.');
  }
  if (period.status !== 'locked') return no(state, 'This period is not locked.');
  if (!reason.trim()) return no(state, 'Give a reason for unlocking.');
  let s = setPeriod(state, { ...period, status: 'published', lockedBy: undefined, lockedAt: undefined });
  s = log(s, ctx, { action: 'Unlocked', itemType: 'Period', item: formatMonthYear(period.monthEnd), oldValue: 'Locked', newValue: `Published · reason: ${reason.trim()}` });
  return ok(s);
}

/**
 * Starts the next close: copies the template and account list to the next
 * month, every status Not Started, no sign-offs, due dates recalculated.
 * The previous period stays, locked and read-only.
 */
export function startNextClose(state: ClosureState, ctx: Ctx): Result {
  const period = activePeriod(state);
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can start the next close.');
  if (period.status !== 'locked') return no(state, `Lock ${formatMonthYear(period.monthEnd)} before starting the next close.`);
  const monthEnd = nextMonthEnd(period.monthEnd);
  if (state.periods.some((p) => p.monthEnd === monthEnd)) return no(state, `${formatMonthYear(monthEnd)} has already been started.`);
  const next = buildPeriod({ monthEnd, ownerId: period.ownerId, taskTemplates: state.taskTemplates, stepTemplates: state.stepTemplates, accounts: state.accounts, roles: state.roles, users: state.users, dependencies: state.dependencies });
  // Opening GL balances come from the closing balances until a new trial balance is imported.
  const carried: Period = { ...next, recs: next.recs.map((r) => withGl(r, period.recs.find((x) => x.accountNumber === r.accountNumber)?.glBalance ?? 0)) };
  let s: ClosureState = { ...state, periods: [...state.periods, carried], activePeriodId: carried.id };
  s = log(s, ctx, {
    action: 'Close started',
    itemType: 'Period',
    item: formatMonthYear(monthEnd),
    periodId: carried.id,
    newValue: `Draft · ${carried.tasks.length} tasks · ${carried.steps.length} steps · ${carried.recs.length} accounts · target ${targetClose(carried, state.holidays)}`,
  });
  return ok(s);
}

export function switchPeriod(state: ClosureState, id: string): ClosureState {
  return state.periods.some((p) => p.id === id) ? { ...state, activePeriodId: id } : state;
}

/**
 * Prototype only: finishes every open item in the period the way the team
 * would — owners complete their steps, the reviewer signs, the CFO
 * approves 6.6.2 and every account ties — so lock and roll forward can be
 * shown without clicking through 120 steps. Every change is logged.
 */
export function demoFinishClose(state: ClosureState, ctx: Ctx): Result {
  const period = activePeriod(state);
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can run the demo shortcut.');
  const refused = editPeriod(state, ctx, 'Demo finish', 'Period');
  if (refused) return refused;
  const cfo = state.users.find((u) => u.role === 'CFO');
  const second = state.users.find((u) => u.role === 'Reviewer');
  const reviewerFor = (preparer: string, task: Task) => (task.reviewerId !== preparer ? task.reviewerId : (second?.id ?? ''));
  let n = 0;
  const steps = period.steps.map((x) => {
    const task = findTask(period, x.taskRef);
    if (!task) return x;
    if (isDone(x.status)) {
      if (x.reviewerId || x.status === 'na') return x;
      n += 1;
      return { ...x, reviewerId: reviewerFor(x.preparerId ?? '', task), dateReviewed: ctx.today };
    }
    n += 1;
    const preparer = x.ref === '6.6.2' ? (cfo?.id ?? task.ownerId) : (x.preparerId ?? task.ownerId);
    const reviewer = x.ref === '6.6.2' ? (state.users.find((u) => u.role === 'Controller')?.id ?? '') : reviewerFor(preparer, task);
    return { ...x, status: 'complete' as const, preparerId: preparer, datePrepared: ctx.today, reviewerId: reviewer, dateReviewed: ctx.today };
  });
  const controller = state.users.find((u) => u.role === 'Controller')?.id ?? '';
  const recs = period.recs.map((r) => {
    if (recStatus(r, state.company.materialityThreshold) === 'reconciled') return r;
    const owner = r.ownerId ?? resolveOwner('GL Accountant', state.roles).ownerId;
    return { ...r, supportBalance: r.glBalance, ownerId: owner, preparerId: owner, datePrepared: ctx.today, reviewerId: owner === controller ? (second?.id ?? '') : controller, dateReviewed: ctx.today };
  });
  let s = setPeriod(state, { ...period, steps, recs });
  s = log(s, ctx, { action: 'Demo shortcut', itemType: 'Period', item: formatMonthYear(period.monthEnd), newValue: `${n} step sign-offs and all open reconciliations completed (prototype only)` });
  s = afterStepChange(state, s, ctx, '', false);
  return ok(s);
}

// Template editor

export interface TaskInput {
  phase: number;
  area: string;
  name: string;
  gaap: string;
  owner: string;
  closeDay: number;
  scope: TaskTemplate['scope'];
}

function nextTaskRef(templates: readonly TaskTemplate[], phase: number): string {
  const nums = templates.filter((t) => t.phase === phase).map((t) => Number(t.ref.split('.')[1] ?? 0));
  return `${phase}.${Math.max(0, ...nums) + 1}`;
}

function nextStepRef(templates: readonly StepTemplate[], taskRef: string): string {
  const nums = templates.filter((s) => s.taskRef === taskRef).map((s) => Number(s.ref.split('.')[2] ?? 0));
  return `${taskRef}.${Math.max(0, ...nums) + 1}`;
}

function renumber<T extends { sortOrder: number }>(items: readonly T[]): T[] {
  return items.map((t, i) => ({ ...t, sortOrder: i + 1 }));
}

/** Orders templates by phase, then the given order inside it. */
function orderTasks(templates: readonly TaskTemplate[]): TaskTemplate[] {
  return renumber(templates.toSorted((a, b) => a.phase - b.phase || a.sortOrder - b.sortOrder));
}

function orderSteps(steps: readonly StepTemplate[], tasks: readonly TaskTemplate[]): StepTemplate[] {
  const taskOrder = new Map(tasks.map((t) => [t.ref, t.sortOrder]));
  return renumber(steps.toSorted((a, b) => (taskOrder.get(a.taskRef) ?? 0) - (taskOrder.get(b.taskRef) ?? 0) || a.sortOrder - b.sortOrder));
}

function templateGuard(state: ClosureState, ctx: Ctx, applyToOpen: boolean): string | null {
  if (!isController(userById(state.users, ctx.by))) return 'Only the Controller can edit the checklist template.';
  if (applyToOpen && activePeriod(state).status === 'locked') return 'The open period is locked; untick "apply to the open period" or unlock it.';
  return null;
}

function withGl(r: Reconciliation, glBalance: number): Reconciliation {
  return { ...r, glBalance };
}

function taskFromTemplate(cur: Task, owner: Partial<Pick<Task, 'ownerId' | 'backupId'>>, tpl: TaskTemplate): Task {
  return { ...cur, ...owner, phase: tpl.phase, area: tpl.area, name: tpl.name, gaap: tpl.gaap, owner: tpl.owner, closeDay: tpl.closeDay, sortOrder: tpl.sortOrder, scope: tpl.scope };
}

function stepFromTemplate(cur: Step, tpl: StepTemplate): Step {
  return { ...cur, text: tpl.text, sortOrder: tpl.sortOrder, scope: tpl.scope };
}

/** Brings the open period's copy in line with the template, keeping statuses of items that stay. */
function syncOpenPeriod(state: ClosureState): ClosureState {
  const period = activePeriod(state);
  const flags = { isQuarterEnd: period.isQuarterEnd, isYearEnd: period.isYearEnd };
  const tasks = state.taskTemplates
    .filter((t) => inScope(t.scope, flags))
    .map((tpl) => {
      const cur = findTask(period, tpl.ref);
      if (!cur) return newTask(tpl, state.roles, state.users);
      const owner = cur.owner === tpl.owner ? {} : resolveOwner(tpl.owner, state.roles);
      return taskFromTemplate(cur, owner, tpl);
    });
  const refs = new Set(tasks.map((t) => t.ref));
  const steps = state.stepTemplates
    .filter((x) => refs.has(x.taskRef) && inScope(x.scope, flags))
    .map((tpl) => {
      const cur = findStep(period, tpl.ref);
      return cur ? stepFromTemplate(cur, tpl) : newStep(tpl);
    });
  return setPeriod(state, { ...period, tasks, steps });
}

function afterTemplate(state: ClosureState, applyToOpen: boolean): ClosureState {
  return applyToOpen ? syncOpenPeriod(state) : state;
}

export function saveTaskTemplate(state: ClosureState, ctx: Ctx, input: TaskInput, applyToOpen: boolean, ref?: string): Result {
  const guard = templateGuard(state, ctx, applyToOpen);
  if (guard) return no(state, guard);
  if (!input.name.trim() || !input.area.trim() || !input.owner.trim()) return no(state, 'Name, area and owner are required.');
  if (!Number.isInteger(input.closeDay) || input.closeDay === 0 || input.closeDay < -10 || input.closeDay > 15) return no(state, 'Close day is a whole number from -10 to 15, not 0.');
  const existing = ref ? state.taskTemplates.find((t) => t.ref === ref) : undefined;
  let taskTemplates: TaskTemplate[];
  let item: string;
  if (existing) {
    item = existing.ref;
    taskTemplates = state.taskTemplates.map((t) => (t.ref === existing.ref ? { ...t, ...input, name: input.name.trim(), area: input.area.trim() } : t));
  } else {
    item = nextTaskRef(state.taskTemplates, input.phase);
    taskTemplates = [...state.taskTemplates, { ref: item, ...input, name: input.name.trim(), area: input.area.trim(), sortOrder: 10_000 }];
  }
  taskTemplates = orderTasks(taskTemplates);
  let s: ClosureState = { ...state, taskTemplates, stepTemplates: orderSteps(state.stepTemplates, taskTemplates) };
  if (!existing) {
    const stepRef = `${item}.1`;
    s = { ...s, stepTemplates: orderSteps([...s.stepTemplates, { ref: stepRef, taskRef: item, text: 'Describe the first step', sortOrder: 10_000, scope: input.scope }], taskTemplates) };
  }
  s = afterTemplate(s, applyToOpen);
  s = log(s, ctx, {
    action: existing ? 'Template edited' : 'Template task added',
    itemType: 'Template',
    item: `${item} ${input.name.trim()}`,
    oldValue: existing ? `${existing.area} · ${existing.owner} · ${dayLabel(existing.closeDay)}` : '',
    newValue: `${input.area} · ${input.owner} · ${dayLabel(input.closeDay)}${applyToOpen ? ' · applied to open period' : ''}`,
  });
  return ok(s);
}

export function removeTaskTemplate(state: ClosureState, ctx: Ctx, ref: string, applyToOpen: boolean): Result {
  const guard = templateGuard(state, ctx, applyToOpen);
  if (guard) return no(state, guard);
  const t = state.taskTemplates.find((x) => x.ref === ref);
  if (!t) return ok(state);
  const taskTemplates = orderTasks(state.taskTemplates.filter((x) => x.ref !== ref));
  let s: ClosureState = { ...state, taskTemplates, stepTemplates: orderSteps(state.stepTemplates.filter((x) => x.taskRef !== ref), taskTemplates) };
  s = afterTemplate(s, applyToOpen);
  s = log(s, ctx, { action: 'Template task removed', itemType: 'Template', item: `${ref} ${t.name}`, newValue: applyToOpen ? 'Also removed from the open period' : 'Future periods only' });
  return ok(s);
}

export function moveTaskTemplate(state: ClosureState, ctx: Ctx, ref: string, dir: -1 | 1, applyToOpen: boolean): Result {
  const guard = templateGuard(state, ctx, applyToOpen);
  if (guard) return no(state, guard);
  const t = state.taskTemplates.find((x) => x.ref === ref);
  if (!t) return ok(state);
  const siblings = state.taskTemplates.filter((x) => x.phase === t.phase).toSorted((a, b) => a.sortOrder - b.sortOrder);
  const i = siblings.findIndex((x) => x.ref === ref);
  const other = siblings[i + dir];
  if (!other) return ok(state);
  const taskTemplates = orderTasks(state.taskTemplates.map((x) => (x.ref === ref ? { ...x, sortOrder: other.sortOrder } : x.ref === other.ref ? { ...x, sortOrder: t.sortOrder } : x)));
  let s: ClosureState = { ...state, taskTemplates, stepTemplates: orderSteps(state.stepTemplates, taskTemplates) };
  s = afterTemplate(s, applyToOpen);
  s = log(s, ctx, { action: 'Template reordered', itemType: 'Template', item: ref, newValue: dir < 0 ? `Moved above ${other.ref}` : `Moved below ${other.ref}` });
  return ok(s);
}

export function saveStepTemplate(state: ClosureState, ctx: Ctx, taskRef: string, text: string, applyToOpen: boolean, ref?: string): Result {
  const guard = templateGuard(state, ctx, applyToOpen);
  if (guard) return no(state, guard);
  if (!text.trim()) return no(state, 'Write the step.');
  const task = state.taskTemplates.find((t) => t.ref === taskRef);
  if (!task) return no(state, `Task ${taskRef} not found.`);
  const existing = ref ? state.stepTemplates.find((x) => x.ref === ref) : undefined;
  const stepTemplates = existing
    ? state.stepTemplates.map((x) => (x.ref === existing.ref ? { ...x, text: text.trim() } : x))
    : orderSteps([...state.stepTemplates, { ref: nextStepRef(state.stepTemplates, taskRef), taskRef, text: text.trim(), sortOrder: 10_000, scope: task.scope }], state.taskTemplates);
  let s: ClosureState = { ...state, stepTemplates };
  s = afterTemplate(s, applyToOpen);
  s = log(s, ctx, { action: existing ? 'Template edited' : 'Template step added', itemType: 'Template', item: existing?.ref ?? nextStepRef(state.stepTemplates, taskRef), oldValue: existing?.text ?? '', newValue: text.trim() });
  return ok(s);
}

export function removeStepTemplate(state: ClosureState, ctx: Ctx, ref: string, applyToOpen: boolean): Result {
  const guard = templateGuard(state, ctx, applyToOpen);
  if (guard) return no(state, guard);
  const step = state.stepTemplates.find((x) => x.ref === ref);
  if (!step) return ok(state);
  if (state.stepTemplates.filter((x) => x.taskRef === step.taskRef).length === 1) return no(state, 'A task needs at least one step. Remove the task instead.');
  let s: ClosureState = { ...state, stepTemplates: orderSteps(state.stepTemplates.filter((x) => x.ref !== ref), state.taskTemplates) };
  s = afterTemplate(s, applyToOpen);
  s = log(s, ctx, { action: 'Template step removed', itemType: 'Template', item: ref, oldValue: step.text });
  return ok(s);
}

export function moveStepTemplate(state: ClosureState, ctx: Ctx, ref: string, dir: -1 | 1, applyToOpen: boolean): Result {
  const guard = templateGuard(state, ctx, applyToOpen);
  if (guard) return no(state, guard);
  const step = state.stepTemplates.find((x) => x.ref === ref);
  if (!step) return ok(state);
  const siblings = state.stepTemplates.filter((x) => x.taskRef === step.taskRef).toSorted((a, b) => a.sortOrder - b.sortOrder);
  const i = siblings.findIndex((x) => x.ref === ref);
  const other = siblings[i + dir];
  if (!other) return ok(state);
  const stepTemplates = orderSteps(
    state.stepTemplates.map((x) => (x.ref === ref ? { ...x, sortOrder: other.sortOrder } : x.ref === other.ref ? { ...x, sortOrder: step.sortOrder } : x)),
    state.taskTemplates,
  );
  let s: ClosureState = { ...state, stepTemplates };
  s = afterTemplate(s, applyToOpen);
  s = log(s, ctx, { action: 'Template reordered', itemType: 'Template', item: ref, newValue: dir < 0 ? `Moved above ${other.ref}` : `Moved below ${other.ref}` });
  return ok(s);
}

// Session

/** The as-of date and close day used across the app, for a period. */
export function closePosition(state: ClosureState, period: Period, today: string): { asOf: string; day: number } {
  const asOf = asOfDate(period, today);
  return { asOf, day: currentCloseDay(period, asOf, state.holidays) };
}

