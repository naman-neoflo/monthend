import { rollUp, stepsOf } from './rollup';
import type { TaskStatus } from './rollup';
import type { DoneRule, Period, Task, TaskDependency } from './types';

/**
 * Hand-off state sits beside the task status and never changes it:
 * Done (Complete), Waiting (not started, an input still open), Ready (not
 * started, every input done), Started early (work began before the inputs
 * were done) and In progress (work under way with every input done).
 */
export type HandoffState = 'done' | 'waiting' | 'ready' | 'started_early' | 'in_progress';

export const HANDOFF_LABEL: Record<HandoffState, string> = {
  done: 'Done',
  waiting: 'Waiting',
  ready: 'Ready',
  started_early: 'Started early',
  in_progress: 'In progress',
};

export const DONE_RULE_LABEL: Record<DoneRule, string> = {
  complete: 'Complete',
  reviewed: 'Complete and reviewed',
};

export interface Handoff {
  state: HandoffState;
  /** Every task this one waits for, in checklist order. */
  waitsFor: TaskDependency[];
  /** The inputs not done yet. */
  open: string[];
  /** Tasks that wait for this one. */
  feeds: string[];
}

function order(period: Period): Map<string, number> {
  return new Map(period.tasks.map((t) => [t.ref, t.sortOrder]));
}

/** Each task's status, worked out once for the whole period. */
export function statusMap(period: Period): Map<string, TaskStatus> {
  return new Map(period.tasks.map((t) => [t.ref, rollUp(stepsOf(period, t.ref))]));
}

/** A predecessor is done when Complete, or Complete and reviewed when the hand-off says so. */
export function predecessorDone(task: Task | undefined, status: TaskStatus | undefined, rule: DoneRule): boolean {
  if (!task) return true;
  if (status !== 'complete') return false;
  return rule === 'complete' || Boolean(task.reviewerSignedBy);
}

export function handoffState(status: TaskStatus, open: number, startedEarly: boolean): HandoffState {
  if (status === 'complete') return 'done';
  if (status === 'in_progress') return open > 0 ? 'started_early' : 'in_progress';
  if (open === 0) return 'ready';
  return startedEarly ? 'started_early' : 'waiting';
}

/** Hand-off state of every task in the period. Dependencies on tasks not in the period are ignored. */
export function handoffs(period: Period, statuses: ReadonlyMap<string, TaskStatus> = statusMap(period)): Map<string, Handoff> {
  const byRef = new Map(period.tasks.map((t) => [t.ref, t]));
  const sort = order(period);
  const deps = period.dependencies.filter((d) => byRef.has(d.taskRef) && byRef.has(d.predecessorRef));
  const bySort = (a: string, b: string) => (sort.get(a) ?? 0) - (sort.get(b) ?? 0);
  const out = new Map<string, Handoff>();
  for (const t of period.tasks) {
    const waitsFor = deps.filter((d) => d.taskRef === t.ref).toSorted((a, b) => bySort(a.predecessorRef, b.predecessorRef));
    const open = waitsFor.filter((d) => !predecessorDone(byRef.get(d.predecessorRef), statuses.get(d.predecessorRef), d.doneRule)).map((d) => d.predecessorRef);
    const feeds = deps.filter((d) => d.predecessorRef === t.ref).map((d) => d.taskRef).toSorted(bySort);
    out.set(t.ref, { state: handoffState(statuses.get(t.ref) ?? 'not_started', open.length, Boolean(t.startedEarly)), waitsFor, open, feeds });
  }
  return out;
}

/** "Waiting for 26 tasks: 1.2, 1.4, 1.7, 1.8, 1.9 and 21 more" */
export function waitingMessage(open: readonly string[]): string {
  const shown = open.slice(0, 5).join(', ');
  return `Waiting for ${open.length} task${open.length === 1 ? '' : 's'}: ${shown}${open.length > 5 ? ` and ${open.length - 5} more` : ''}`;
}

/**
 * The loop a new set of inputs for `taskRef` would close, as a path from
 * the task back to itself, or null when there is none.
 */
export function findLoop(deps: readonly TaskDependency[], taskRef: string, preds: readonly string[]): string[] | null {
  const edges = new Map<string, string[]>();
  for (const d of deps) {
    if (d.taskRef === taskRef) continue;
    edges.set(d.taskRef, [...(edges.get(d.taskRef) ?? []), d.predecessorRef]);
  }
  edges.set(taskRef, [...preds]);
  // A loop exists when, walking "waits for" from taskRef, we come back to it.
  const seen = new Set<string>();
  const walk = (ref: string, path: string[]): string[] | null => {
    for (const next of edges.get(ref) ?? []) {
      if (next === taskRef) return [...path, next];
      if (seen.has(next)) continue;
      seen.add(next);
      const found = walk(next, [...path, next]);
      if (found) return found;
    }
    return null;
  };
  return walk(taskRef, [taskRef]);
}
