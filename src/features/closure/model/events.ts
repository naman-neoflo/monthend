import { formatLong, formatShort } from '@/shared/lib/workday';

import { taskDue } from './calendar';
import { handoffs, statusMap } from './handoff';
import { notice } from './notices';
import { shortName } from './people';
import { activePeriod, controllerOf, log, setPeriod, withTask } from './plumbing';
import { lockReadiness } from './readiness';
import type { ClosureState, Ctx, Period, Task } from './types';

/** "1.12 Expense accruals (received not invoiced)" */
export function taskLabel(t: Pick<Task, 'ref' | 'name'>): string {
  return `${t.ref} ${t.name}`;
}

/**
 * What a step change sets off: tasks whose last input just finished become
 * Ready and their owners are told; tasks already started on an input that
 * was just reopened are flagged; and the Controller and CFO hear when the
 * period meets every lock rule.
 */
export function afterStepChange(before: ClosureState, after: ClosureState, ctx: Ctx, taskRef: string, reopened: boolean): ClosureState {
  const pBefore = activePeriod(before);
  let s = after;
  const period = activePeriod(s);
  const hBefore = handoffs(pBefore);
  const statuses = statusMap(period);
  const hAfter = handoffs(period, statuses);
  const byRef = new Map(period.tasks.map((t) => [t.ref, t]));

  for (const t of period.tasks) {
    const was = hBefore.get(t.ref);
    const now = hAfter.get(t.ref);
    if (!was || !now || was.open.length === 0 || now.open.length > 0 || now.state === 'done') continue;
    const finishers = [...new Set(now.waitsFor.map((d) => byRef.get(d.predecessorRef)?.ownerId ?? ''))].map((id) => shortName(s.users, id)).join(', ');
    const due = taskDue(period, t, s.holidays);
    s = notice(s, ctx, {
      code: 'N5',
      to: [t.ownerId],
      taskRef: t.ref,
      title: `Your inputs are ready: ${t.ref}`,
      text: `Your inputs are ready: ${taskLabel(t)}, due ${formatLong(due)}. Finished by ${finishers}.`,
      link: `task:${t.ref}`,
    });
  }

  if (reopened) {
    const changed = byRef.get(taskRef);
    const feeds = hAfter.get(taskRef)?.feeds ?? [];
    let p = activePeriod(s);
    const flagged: Task[] = [];
    for (const ref of feeds) {
      const succ = byRef.get(ref);
      if (!succ || succ.inputChanged) continue;
      const started = statuses.get(ref) !== 'not_started' || succ.startedEarly;
      if (!started) continue;
      p = withTask(p, ref, (t) => ({ ...t, inputChanged: { at: ctx.at, by: ctx.by, predecessorRef: taskRef } }));
      flagged.push(succ);
    }
    if (flagged.length > 0 && changed) {
      s = setPeriod(s, p);
      for (const succ of flagged) {
        s = log(s, ctx, { action: 'Input changed flag set', itemType: 'Task', item: succ.ref, newValue: `${changed.ref} reopened by ${shortName(s.users, ctx.by)}` });
        s = notice(s, ctx, {
          code: 'N13',
          to: [succ.ownerId, controllerOf(s, period)],
          taskRef: succ.ref,
          key: ctx.at,
          title: `Input changed after start: ${succ.ref}`,
          text: `${taskLabel(changed)} was reopened by ${shortName(s.users, ctx.by)}. Recheck ${taskLabel(succ)}.`,
          link: `task:${succ.ref}`,
        });
      }
    }
  }

  return lockNotice(before, s, ctx);
}

/** Tells the Controller and CFO once the period meets every lock rule. */
export function lockNotice(before: ClosureState, after: ClosureState, ctx: Ctx): ClosureState {
  const was = lockReadiness(before, activePeriod(before)).ready;
  const period = activePeriod(after);
  if (was || !lockReadiness(after, period).ready) return after;
  const cfo = after.users.filter((u) => u.role === 'CFO' && u.active).map((u) => u.id);
  return notice(after, ctx, {
    code: 'N15',
    to: [controllerOf(after, period), ...cfo],
    includeSelf: true,
    title: 'Ready to lock',
    text: `${periodName(period)} meets every lock rule.`,
    link: 'archive',
  });
}

export function periodName(period: Pick<Period, 'monthEnd'>): string {
  const [y, m] = period.monthEnd.split('-');
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[Number(m) - 1] ?? ''} ${y ?? ''}`;
}

export interface DateChange {
  ref: string;
  name: string;
  ownerId: string;
  from: string;
  to: string;
}

export interface OwnerChange {
  ref: string;
  name: string;
  from: string;
  to: string;
  due: string;
}

export interface ChangeSet {
  dates: DateChange[];
  owners: OwnerChange[];
}

/** What a change does to the open tasks of the active period: moved due dates and new owners. */
export function changesBetween(before: ClosureState, after: ClosureState): ChangeSet {
  const pb = activePeriod(before);
  const pa = activePeriod(after);
  if (pb.id !== pa.id) return { dates: [], owners: [] };
  const statuses = statusMap(pa);
  const dates: DateChange[] = [];
  const owners: OwnerChange[] = [];
  for (const t of pa.tasks) {
    const old = pb.tasks.find((x) => x.ref === t.ref);
    if (!old || statuses.get(t.ref) === 'complete') continue;
    const from = taskDue(pb, old, before.holidays);
    const to = taskDue(pa, t, after.holidays);
    if (from !== to) dates.push({ ref: t.ref, name: t.name, ownerId: t.ownerId, from, to });
    if (old.ownerId !== t.ownerId) owners.push({ ref: t.ref, name: t.name, from: old.ownerId, to: t.ownerId, due: to });
  }
  return { dates, owners };
}

export function hasChanges(c: ChangeSet): boolean {
  return c.dates.length > 0 || c.owners.length > 0;
}

/**
 * After publishing, a change that moves dates or owners needs a reason;
 * affected owners get "Dates changed" (N2), new owners "Task assigned" (N3)
 * and the old owner a note. Before publishing nothing is sent.
 */
export function announceChanges(before: ClosureState, after: ClosureState, ctx: Ctx, reason: string | undefined): { state: ClosureState; error?: string } {
  const period = activePeriod(after);
  if (period.status !== 'published') return { state: after };
  const changes = changesBetween(before, after);
  if (!hasChanges(changes)) return { state: after };
  const why = reason?.trim() ?? '';
  if (!why) return { state: before, error: 'This changes a published calendar: give a reason, so the people affected know why.' };
  let s = after;
  for (const d of changes.dates) {
    s = notice(s, ctx, {
      code: 'N2',
      to: [d.ownerId],
      taskRef: d.ref,
      key: ctx.at,
      title: `Due date moved: ${d.ref}`,
      text: `${d.ref} ${d.name}: due date moved from ${formatLong(d.from)} to ${formatLong(d.to)}. Reason: ${why}.`,
      link: `task:${d.ref}`,
    });
  }
  for (const o of changes.owners) {
    s = notice(s, ctx, {
      code: 'N3',
      to: [o.to],
      taskRef: o.ref,
      key: ctx.at,
      title: `Assigned to you: ${o.ref}`,
      text: `${o.ref} ${o.name} is now yours, due ${formatLong(o.due)}. Assigned by ${shortName(s.users, ctx.by)}.`,
      link: `task:${o.ref}`,
    });
    s = notice(s, ctx, {
      code: 'N3',
      to: [o.from],
      taskRef: o.ref,
      key: `${ctx.at}:old`,
      title: `Moved to ${shortName(s.users, o.to)}: ${o.ref}`,
      text: `${o.ref} ${o.name} moved from you to ${shortName(s.users, o.to)} (due ${formatShort(o.due)}). Reason: ${why}.`,
      link: `task:${o.ref}`,
    });
  }
  if (changes.dates.length > 0) {
    const people = new Set(changes.dates.map((d) => d.ownerId)).size;
    s = log(s, ctx, { action: 'Dates changed', itemType: 'Period', item: periodName(period), newValue: `${changes.dates.length} tasks for ${people} people · reason: ${why}` });
  }
  return { state: s };
}
