import { formatLong, formatShort, isWorkingDay, workday, workingDaysBetween } from '@/shared/lib/workday';

import { holidaySet, taskDue } from './calendar';
import { afterStepChange, announceChanges, periodName, taskLabel } from './events';
import { findLoop, handoffs, waitingMessage } from './handoff';
import { nextId } from './ids';
import { DIGEST_CODES, NOTICE_LABEL, calendarFile, dueLine, sendNotices, wantsEmail } from './notices';
import type { NoticeInput } from './notices';
import { canWork, isController, shortName, userById } from './people';
import { activePeriod, controllerOf, editPeriod, findTask, log, no, ok, setPeriod, withTask } from './plumbing';
import { isDone, taskViews } from './status';
import type { TaskView } from './status';
import type { ClosureState, Ctx, DoneRule, Email, NotificationPreference, OutOfOffice, Period, Result, TaskDependency } from './types';

// Add-on 1: publish the calendar, hand-offs, out of office and reminders.

export interface PlanTask {
  ref: string;
  name: string;
  due: string;
  manual: boolean;
}

export interface PersonPlan {
  userId: string;
  tasks: PlanTask[];
  first: string;
  last: string;
  /** When the person pressed "Got it", if they have. */
  acknowledgedAt?: string | undefined;
}

export interface PlanWarning {
  /** A blocking warning stops Publish. */
  blocking: boolean;
  text: string;
  ref?: string | undefined;
}

export interface PublishPlan {
  people: PersonPlan[];
  warnings: PlanWarning[];
  blocked: boolean;
}

function depKey(d: TaskDependency): string {
  return `${d.predecessorRef}:${d.doneRule}`;
}

function awayOn(state: ClosureState, userId: string, date: string): OutOfOffice | undefined {
  return state.outOfOffice.find((o) => o.userId === userId && o.from <= date && date <= o.to);
}

/** Who gets what when the calendar is published, and what would stop it. */
export function publishPlan(state: ClosureState, period: Period = activePeriod(state)): PublishPlan {
  const H = state.holidays;
  const due = new Map(period.tasks.map((t) => [t.ref, taskDue(period, t, H)]));
  const warnings: PlanWarning[] = [];
  const byOwner = new Map<string, PlanTask[]>();
  for (const t of period.tasks.toSorted((a, b) => a.sortOrder - b.sortOrder)) {
    const d = due.get(t.ref) ?? '';
    const owner = userById(state.users, t.ownerId);
    if (!owner?.active) {
      warnings.push({ blocking: true, ref: t.ref, text: `${taskLabel(t)} has no owner.` });
      continue;
    }
    byOwner.set(owner.id, [...(byOwner.get(owner.id) ?? []), { ref: t.ref, name: t.name, due: d, manual: Boolean(t.dueManual) }]);
    const away = awayOn(state, owner.id, d);
    if (away) warnings.push({ blocking: false, ref: t.ref, text: `${t.ref} is due ${formatShort(d)} while ${shortName(state.users, owner.id)} is out of office (${formatShort(away.from)}–${formatShort(away.to)}).` });
  }
  for (const dep of period.dependencies) {
    const a = due.get(dep.taskRef);
    const b = due.get(dep.predecessorRef);
    if (a && b && a < b) warnings.push({ blocking: false, ref: dep.taskRef, text: `${dep.taskRef} is due ${formatShort(a)}, before ${dep.predecessorRef} which it waits for (due ${formatShort(b)}).` });
  }
  const people = [...byOwner.entries()].map(([userId, tasks]) => {
    const dates = tasks.map((t) => t.due).toSorted();
    return { userId, tasks, first: dates[0] ?? '', last: dates.at(-1) ?? '', acknowledgedAt: period.acknowledgements.find((a) => a.userId === userId)?.at };
  });
  for (const p of people) {
    const u = userById(state.users, p.userId);
    if (!u?.email.trim()) warnings.push({ blocking: true, text: `${u?.name ?? p.userId} has no email address.` });
  }
  people.sort((a, b) => a.first.localeCompare(b.first) || (userById(state.users, a.userId)?.name ?? '').localeCompare(userById(state.users, b.userId)?.name ?? ''));
  return { people, warnings, blocked: warnings.some((w) => w.blocking) };
}

/** People with tasks in a published period who have not pressed "Got it". */
export function unconfirmed(state: ClosureState, period: Period = activePeriod(state)): string[] {
  if (period.status === 'draft') return [];
  const acked = new Set(period.acknowledgements.map((a) => a.userId));
  return [...new Set(period.tasks.map((t) => t.ownerId))].filter((id) => id && !acked.has(id) && userById(state.users, id)?.active);
}

/**
 * Publishes a Draft: dates are fixed, the audit log records it, and each
 * owner gets one "Calendar published" notice listing their tasks, with a
 * calendar file attached to the email.
 */
export function publishCalendar(state: ClosureState, ctx: Ctx): Result {
  const period = activePeriod(state);
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can publish the calendar.');
  if (period.status === 'locked') return no(state, `${periodName(period)} is locked.`);
  if (period.status === 'published') return no(state, `${periodName(period)} is already published.`);
  const plan = publishPlan(state, period);
  if (plan.blocked) return no(state, `Fix before publishing: ${plan.warnings.filter((w) => w.blocking).map((w) => w.text).join(' ')}`);
  const published: Period = { ...period, status: 'published', publishedAt: ctx.at, publishedBy: ctx.by };
  let s = setPeriod(state, published);
  s = log(s, ctx, { action: 'Calendar published', itemType: 'Period', item: periodName(period), oldValue: 'Draft', newValue: `${period.tasks.length} tasks for ${plan.people.length} people` });
  for (const p of plan.people) {
    const n = p.tasks.length;
    const text = `${periodName(period)} close is published. You have ${n} task${n === 1 ? '' : 's'}, first due ${formatLong(p.first)}.`;
    s = sendNotices(s, ctx, {
      code: 'N1',
      to: [p.userId],
      includeSelf: true,
      key: period.id,
      title: `${periodName(period)} close is published`,
      text: `${text} ${p.tasks.map((t) => `${t.ref} ${t.name} (${formatShort(t.due)})`).join(' · ')}`,
      link: 'my-tasks',
      emailLines: [text, ...p.tasks.map(dueLine), 'Press “Got it” on My tasks to confirm you have seen them.'],
      attachment: { fileName: `${period.monthEnd.slice(0, 7)}-close.ics`, content: calendarFile(state.company.name, period, p.userId, p.tasks, ctx.at) },
    }).state;
  }
  return ok(s, `${periodName(period)} published to ${plan.people.length} people.`);
}

/** "Got it": the person confirms they have seen their tasks. */
export function acknowledgeCalendar(state: ClosureState, ctx: Ctx): Result {
  const period = activePeriod(state);
  if (period.status === 'draft') return no(state, 'The calendar is not published yet.');
  if (period.acknowledgements.some((a) => a.userId === ctx.by)) return ok(state);
  if (!period.tasks.some((t) => t.ownerId === ctx.by)) return no(state, 'You have no tasks in this close to confirm.');
  let s = setPeriod(state, { ...period, acknowledgements: [...period.acknowledgements, { userId: ctx.by, at: ctx.at }] });
  s = log(s, ctx, { action: 'Calendar acknowledged', itemType: 'Period', item: periodName(period), newValue: `Confirmed by ${shortName(state.users, ctx.by)}` });
  s = { ...s, notifications: s.notifications.map((n) => (n.userId === ctx.by && n.periodId === period.id && (n.code === 'N1' || n.code === 'N4') && !n.read ? { ...n, read: true, readAt: ctx.at } : n)) };
  return ok(s);
}

/** A due date set by hand, with a reason; kept when holidays or month-end change. Null clears it. */
export function setManualDate(state: ClosureState, ctx: Ctx, ref: string, date: string | null, reason: string): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can set a manual due date.');
  const refused = editPeriod(state, ctx, 'Manual date', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task) return no(state, `Task ${ref} not found.`);
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return no(state, 'Pick a date.');
  if (!reason.trim()) return no(state, 'Give a reason for the date.');
  if (date !== null && !isWorkingDay(date, holidaySet(state.holidays))) return no(state, `${formatLong(date)} is not a working day.`);
  const old = taskDue(period, task, state.holidays);
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, dueManual: date ?? undefined, manualReason: date === null ? undefined : reason.trim() })));
  const now = taskDue(activePeriod(s), { ...task, dueManual: date ?? undefined }, state.holidays);
  s = log(s, ctx, { action: date === null ? 'Manual date cleared' : 'Manual date set', itemType: 'Task', item: ref, oldValue: formatLong(old), newValue: `${formatLong(now)} · ${reason.trim()}` });
  const a = announceChanges(state, s, ctx, reason);
  return a.error ? no(state, a.error) : ok(a.state);
}

/** The Controller lets a Waiting task start before its inputs are done. */
export function startAnyway(state: ClosureState, ctx: Ctx, ref: string, reason: string): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can start a waiting task early.');
  const refused = editPeriod(state, ctx, 'Start anyway', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  const handoff = handoffs(period).get(ref);
  if (!task || !handoff) return no(state, `Task ${ref} not found.`);
  if (handoff.state !== 'waiting') return no(state, `${ref} is not waiting for anything.`);
  if (!reason.trim()) return no(state, 'Give a reason for starting early.');
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, startedEarly: true, overrideReason: reason.trim() })));
  s = log(s, ctx, { action: 'Start anyway', itemType: 'Task', item: ref, oldValue: waitingMessage(handoff.open), newValue: `Started early · ${reason.trim()}` });
  s = sendNotices(s, ctx, {
    code: 'N5',
    to: [task.ownerId],
    taskRef: ref,
    key: ctx.at,
    title: `You can start ${ref} early`,
    text: `${shortName(state.users, ctx.by)} let you start ${taskLabel(task)} before its inputs are done: ${reason.trim()}. Still ${waitingMessage(handoff.open).toLowerCase()}.`,
    link: `task:${ref}`,
  }).state;
  return ok(s);
}

/** The owner confirms a task was rechecked after one of its inputs was reopened. */
export function confirmRechecked(state: ClosureState, ctx: Ctx, ref: string): Result {
  const refused = editPeriod(state, ctx, 'Recheck', ref);
  if (refused) return refused;
  const period = activePeriod(state);
  const task = findTask(period, ref);
  if (!task?.inputChanged) return ok(state);
  if (!canWork(userById(state.users, ctx.by), task)) return no(state, 'Only the task owner, backup or Controller can confirm the recheck.');
  let s = setPeriod(state, withTask(period, ref, (t) => ({ ...t, inputChanged: undefined })));
  s = log(s, ctx, { action: 'Input changed flag cleared', itemType: 'Task', item: ref, oldValue: `${task.inputChanged.predecessorRef} reopened`, newValue: 'Rechecked' });
  return ok(s);
}

export interface WaitInput {
  predecessorRef: string;
  doneRule: DoneRule;
}

/**
 * Sets what a template task waits for. Refuses a loop. Applies to future
 * periods, and to the open period when asked.
 */
export function setTaskDependencies(state: ClosureState, ctx: Ctx, taskRef: string, waits: readonly WaitInput[], applyToOpen: boolean): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can edit hand-offs.');
  const period = activePeriod(state);
  if (applyToOpen && period.status === 'locked') return no(state, 'The open period is locked; untick "apply to the open period" or unlock it.');
  if (!state.taskTemplates.some((t) => t.ref === taskRef)) return no(state, `Task ${taskRef} not found.`);
  const refs = new Set(state.taskTemplates.map((t) => t.ref));
  const clean = waits.filter((w, i) => w.predecessorRef !== taskRef && refs.has(w.predecessorRef) && waits.findIndex((x) => x.predecessorRef === w.predecessorRef) === i);
  const loop = findLoop(state.dependencies, taskRef, clean.map((w) => w.predecessorRef));
  if (loop) {
    const logged = log(state, ctx, { action: 'Dependency refused', itemType: 'Template', item: taskRef, newValue: `Loop: ${loop.join(' → ')}` });
    return no(logged, `That makes a loop: ${loop.join(' waits for ')}. Remove one of these hand-offs first.`);
  }
  const before = state.dependencies.filter((d) => d.taskRef === taskRef);
  const next: TaskDependency[] = clean.map((w) => ({ taskRef, predecessorRef: w.predecessorRef, doneRule: w.doneRule }));
  const added = next.filter((d) => !before.some((b) => depKey(b) === depKey(d)));
  const removed = before.filter((b) => !next.some((d) => depKey(b) === depKey(d)));
  if (added.length === 0 && removed.length === 0 && !applyToOpen) return ok(state);
  let s: ClosureState = { ...state, dependencies: [...state.dependencies.filter((d) => d.taskRef !== taskRef), ...next] };
  if (applyToOpen) {
    const inPeriod = new Set(period.tasks.map((t) => t.ref));
    s = setPeriod(s, { ...period, dependencies: [...period.dependencies.filter((d) => d.taskRef !== taskRef), ...next.filter((d) => inPeriod.has(d.taskRef) && inPeriod.has(d.predecessorRef))] });
  }
  const where = applyToOpen ? ' · applied to the open period' : ' · future periods';
  for (const d of added) s = log(s, ctx, { action: 'Dependency added', itemType: 'Template', item: taskRef, newValue: `Waits for ${d.predecessorRef}${d.doneRule === 'reviewed' ? ' (complete and reviewed)' : ''}${where}` });
  for (const d of removed) s = log(s, ctx, { action: 'Dependency removed', itemType: 'Template', item: taskRef, oldValue: `Waits for ${d.predecessorRef}`, newValue: where.slice(3) });
  if (applyToOpen) s = afterStepChange(state, s, ctx, taskRef, false);
  return ok(s);
}

/**
 * Out of office: open tasks the person owns that fall due while away move
 * to each task's backup, who is told.
 */
export function setOutOfOffice(state: ClosureState, ctx: Ctx, userId: string, from: string, to: string): Result {
  const user = userById(state.users, ctx.by);
  if (ctx.by !== userId && !isController(user)) return no(state, 'Only the person or the Controller can set out-of-office dates.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return no(state, 'Pick a first and last day, in order.');
  const period = activePeriod(state);
  const backupId = state.roles.find((r) => r.primaryId === userId)?.backupId ?? '';
  const record: OutOfOffice = { id: nextId('ooo', ctx), userId, from, to, backupId };
  let s: ClosureState = { ...state, outOfOffice: [...state.outOfOffice, record] };
  s = log(s, ctx, { action: 'Out of office set', itemType: 'User', item: shortName(state.users, userId), newValue: `${formatShort(from)} – ${formatShort(to)}` });
  if (period.status === 'locked') return ok(s);
  const views = taskViews(period, state.holidays, from);
  const moving = views.filter((v) => v.task.ownerId === userId && v.status !== 'complete' && v.due >= from && v.due <= to && v.task.backupId && v.task.backupId !== userId);
  if (moving.length === 0) return ok(s, `No open tasks fall due while ${shortName(state.users, userId)} is away.`);
  let p = activePeriod(s);
  for (const v of moving) p = withTask(p, v.task.ref, (t) => ({ ...t, ownerId: t.backupId, backupId: userId }));
  s = setPeriod(s, p);
  for (const v of moving) {
    s = log(s, ctx, { action: 'Owner changed', itemType: 'Task', item: v.task.ref, oldValue: shortName(state.users, userId), newValue: `${shortName(state.users, v.task.backupId)} (out of office)` });
    s = sendNotices(s, ctx, {
      code: 'N3',
      to: [v.task.backupId],
      taskRef: v.task.ref,
      key: ctx.at,
      title: `Assigned to you: ${v.task.ref}`,
      text: `${taskLabel(v.task)} is now yours while ${shortName(state.users, userId)} is out of office (${formatShort(from)}–${formatShort(to)}), due ${formatLong(v.due)}.`,
      link: `task:${v.task.ref}`,
    }).state;
  }
  return ok(s, `${moving.length} task${moving.length === 1 ? '' : 's'} moved to the backup.`);
}

export function removeOutOfOffice(state: ClosureState, ctx: Ctx, id: string): Result {
  const record = state.outOfOffice.find((o) => o.id === id);
  if (!record) return ok(state);
  if (ctx.by !== record.userId && !isController(userById(state.users, ctx.by))) return no(state, 'Only the person or the Controller can change this.');
  let s: ClosureState = { ...state, outOfOffice: state.outOfOffice.filter((o) => o.id !== id) };
  s = log(s, ctx, { action: 'Out of office removed', itemType: 'User', item: shortName(state.users, record.userId), oldValue: `${formatShort(record.from)} – ${formatShort(record.to)}` });
  return ok(s, 'Removed. Tasks already moved stay with the backup.');
}

export function setPreference(state: ClosureState, ctx: Ctx, pref: NotificationPreference): Result {
  if (pref.userId !== ctx.by) return no(state, 'You can change only your own preferences.');
  const preferences = [...state.preferences.filter((p) => p.userId !== pref.userId), pref];
  return ok({ ...state, preferences });
}

function stateLine(v: TaskView): string {
  if (v.handoff.state === 'waiting') return waitingMessage(v.handoff.open);
  if (v.handoff.state === 'ready') return 'Ready';
  return `${v.done} of ${v.total} steps done`;
}

/**
 * The 9:00 daily job, for one date: due tomorrow, due today, overdue,
 * escalation, upstream late and calendar-not-confirmed, then one digest
 * email per person. Working days only; running it twice sends nothing new.
 */
export function runReminders(state: ClosureState, ctx: Ctx, date: string): Result {
  if (!isController(userById(state.users, ctx.by))) return no(state, 'Only the Controller can run reminders.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return no(state, 'Pick a date.');
  const period = activePeriod(state);
  if (period.status !== 'published') return no(state, period.status === 'draft' ? 'Publish the calendar first: nothing is sent for a Draft.' : `${periodName(period)} is locked: no reminders.`);
  const H = holidaySet(state.holidays);
  if (!isWorkingDay(date, H)) {
    const s = log(state, ctx, { action: 'Reminders run', itemType: 'Period', item: formatLong(date), newValue: 'Not a working day: nothing sent' });
    return ok(s, `${formatLong(date)} is not a working day: nothing sent.`);
  }
  const at = `${date}T09:00:00`;
  const job: Ctx = { by: ctx.by, at, today: date };
  const views = taskViews(period, state.holidays, date);
  const byRef = new Map(views.map((v) => [v.task.ref, v]));
  const tomorrow = workday(date, 1, H);
  const controller = controllerOf(state, period);
  let s = state;
  let tried = 0;
  const fresh: { userId: string; code: NoticeInput['code']; text: string }[] = [];
  const send = (input: NoticeInput) => {
    const to = [...new Set(input.to)].filter((id) => userById(state.users, id)?.active);
    tried += to.length;
    const r = sendNotices(s, job, { ...input, to, includeSelf: true, key: input.key ?? date });
    s = r.state;
    for (const n of r.notices) fresh.push({ userId: n.userId, code: n.code, text: n.text });
  };
  const owner = (id: string) => shortName(state.users, id);

  for (const v of views) {
    if (v.status === 'complete') continue;
    const t = v.task;
    const label = taskLabel(t);
    const link = `task:${t.ref}`;
    if (v.due === tomorrow) send({ code: 'N6', to: [t.ownerId], taskRef: t.ref, title: `Due tomorrow: ${t.ref}`, text: `${label} is due tomorrow (${formatLong(v.due)}). State: ${stateLine(v)}.`, link });
    if (v.due === date) send({ code: 'N7', to: [t.ownerId], taskRef: t.ref, title: `Due today: ${t.ref}`, text: `${label} is due today. ${v.done} of ${v.total} steps done.`, link });
    if (date > v.due) {
      const late = workingDaysBetween(v.due, date, H);
      const open = v.steps.filter((x) => !isDone(x.status)).map((x) => x.ref);
      const upstream = v.handoff.open.length ? ` It is still waiting for ${v.handoff.open.map((r) => `${r} (${owner(byRef.get(r)?.task.ownerId ?? '')})`).join(', ')}.` : '';
      send({ code: 'N9', to: [t.ownerId, t.backupId], taskRef: t.ref, title: `Overdue: ${t.ref}`, text: `${label} is ${late} working day${late === 1 ? '' : 's'} overdue. Open steps: ${open.join(', ')}.${upstream}`, link });
      if (late >= 2) {
        const blocks = v.handoff.feeds.filter((r) => byRef.get(r)?.status !== 'complete').length;
        send({ code: 'N10', to: [controller], taskRef: t.ref, title: `Escalation: ${t.ref}`, text: `${label} (${owner(t.ownerId)}) is ${late} working days overdue and blocks ${blocks} task${blocks === 1 ? '' : 's'}.`, link });
      }
    }
    for (const predRef of v.handoff.open) {
      const pred = byRef.get(predRef);
      if (!pred || !(date > pred.due)) continue;
      send({ code: 'N8', to: [t.ownerId], taskRef: t.ref, key: `${date}:${predRef}`, title: `Upstream task late: ${t.ref}`, text: `${label} may be late: it waits for ${taskLabel(pred.task)} (${owner(pred.task.ownerId)}), which is overdue since ${formatLong(pred.due)}.`, link });
    }
  }

  const publishedOn = period.publishedAt?.slice(0, 10);
  if (publishedOn && date >= workday(publishedOn, 1, H)) {
    const waiting = unconfirmed(state, period);
    for (const id of waiting) send({ code: 'N4', to: [id], title: 'Please confirm your close tasks', text: `Please confirm you have seen your ${periodName(period)} close tasks.`, link: 'my-tasks' });
    if (waiting.length > 0)
      send({ code: 'N4', to: [controller], key: `${date}:list`, title: `${waiting.length} not confirmed`, text: `Not confirmed the ${periodName(period)} calendar yet: ${waiting.map(owner).join(', ')}.`, link: 'setup' });
  }

  // One digest email per person: Ready tasks plus today's reminders.
  const emails: Email[] = [];
  const people = new Set([...fresh.map((f) => f.userId), ...views.filter((v) => v.handoff.state === 'ready').map((v) => v.task.ownerId)]);
  for (const userId of people) {
    const user = userById(state.users, userId);
    const dedupeKey = `digest:${userId}:${date}`;
    if (!user?.active || s.emails.some((e) => e.dedupeKey === dedupeKey)) continue;
    const lines: string[] = [];
    const ready = views.filter((v) => v.task.ownerId === userId && v.handoff.state === 'ready');
    if (ready.length && wantsEmail(s, userId, 'N5')) lines.push(`Ready to start (${ready.length})`, ...ready.map((v) => `  ${dueLine({ ref: v.task.ref, name: v.task.name, due: v.due })}`));
    for (const code of ['N9', 'N10', 'N7', 'N6', 'N8', 'N4'] as const) {
      const mine = fresh.filter((f) => f.userId === userId && f.code === code && DIGEST_CODES.has(code) && wantsEmail(s, userId, code));
      if (mine.length) lines.push(`${NOTICE_LABEL[code]} (${mine.length})`, ...mine.map((f) => `  ${f.text}`));
    }
    if (lines.length === 0) continue;
    emails.push({ id: nextId('e', job), userId, to: user.email, at, kind: 'digest', subject: `Your close for ${formatLong(date)}`, lines, dedupeKey });
  }
  s = { ...s, emails: [...s.emails, ...emails] };
  const sent = fresh.length;
  const skipped = tried - sent;
  s = log(s, ctx, {
    action: 'Reminders run',
    itemType: 'Period',
    item: formatLong(date),
    newValue: `${sent} notices to ${new Set(fresh.map((f) => f.userId)).size} people · ${emails.length} digest emails · ${skipped} duplicates skipped`,
  });
  return ok(s, `${formatShort(date)}: ${sent} notice${sent === 1 ? '' : 's'}, ${emails.length} digest email${emails.length === 1 ? '' : 's'}${skipped ? `, ${skipped} already sent` : ''}.`);
}
