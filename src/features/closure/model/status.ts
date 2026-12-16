import { taskDue } from './calendar';
import type { Holiday, Period, Reconciliation, Step, StepStatus, Task } from './types';

export type TaskStatus = 'not_started' | 'in_progress' | 'complete';

export const STEP_STATUS_LABEL: Record<StepStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  complete: 'Complete',
  na: 'N/A',
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  complete: 'Complete',
};

export function isDone(status: StepStatus): boolean {
  return status === 'complete' || status === 'na';
}

/**
 * A task's status rolls up from its steps: all Complete or N/A → Complete;
 * all Not Started → Not Started; anything else → In Progress.
 */
export function rollUp(steps: readonly Pick<Step, 'status'>[]): TaskStatus {
  if (steps.length > 0 && steps.every((s) => isDone(s.status))) return 'complete';
  if (steps.every((s) => s.status === 'not_started')) return 'not_started';
  return 'in_progress';
}

/** A step is overdue when it is not Complete or N/A and the as-of date is after its due date. */
export function isOverdue(step: Pick<Step, 'status'>, due: string, asOf: string): boolean {
  return !isDone(step.status) && asOf > due;
}

export function stepsOf(period: Period, taskRef: string): Step[] {
  return period.steps.filter((s) => s.taskRef === taskRef).toSorted((a, b) => a.sortOrder - b.sortOrder);
}

/** A step is waiting on a reviewer when it is done and nobody has reviewed it. */
export function awaitingReview(step: Step): boolean {
  return isDone(step.status) && step.status !== 'na' && !step.reviewerId;
}

export interface TaskView {
  task: Task;
  steps: Step[];
  due: string;
  status: TaskStatus;
  done: number;
  total: number;
  overdueSteps: Step[];
  overdue: boolean;
}

export function taskView(period: Period, task: Task, holidays: readonly Holiday[], asOf: string): TaskView {
  const steps = stepsOf(period, task.ref);
  const due = taskDue(period, task, holidays);
  const overdueSteps = steps.filter((s) => isOverdue(s, due, asOf));
  return {
    task,
    steps,
    due,
    status: rollUp(steps),
    done: steps.filter((s) => isDone(s.status)).length,
    total: steps.length,
    overdueSteps,
    overdue: overdueSteps.length > 0,
  };
}

export function taskViews(period: Period, holidays: readonly Holiday[], asOf: string): TaskView[] {
  return period.tasks.toSorted((a, b) => a.sortOrder - b.sortOrder).map((t) => taskView(period, t, holidays, asOf));
}

export interface Tally {
  steps: number;
  complete: number;
  inProgress: number;
  na: number;
  notStarted: number;
  overdue: number;
  /** (Complete + N/A) ÷ total, 0–1. */
  pct: number;
  tasks: number;
  tasksComplete: number;
  tasksInProgress: number;
  tasksNotStarted: number;
  /** The latest due date of the tasks. */
  due: string;
}

export function tally(views: readonly TaskView[]): Tally {
  const steps = views.flatMap((v) => v.steps);
  const complete = steps.filter((s) => s.status === 'complete').length;
  const inProgress = steps.filter((s) => s.status === 'in_progress').length;
  const na = steps.filter((s) => s.status === 'na').length;
  return {
    steps: steps.length,
    complete,
    inProgress,
    na,
    notStarted: steps.length - complete - inProgress - na,
    overdue: views.reduce((n, v) => n + v.overdueSteps.length, 0),
    pct: steps.length === 0 ? 0 : (complete + na) / steps.length,
    tasks: views.length,
    tasksComplete: views.filter((v) => v.status === 'complete').length,
    tasksInProgress: views.filter((v) => v.status === 'in_progress').length,
    tasksNotStarted: views.filter((v) => v.status === 'not_started').length,
    due: views.reduce((d, v) => (v.due > d ? v.due : d), ''),
  };
}

export function pctLabel(pct: number): string {
  return `${Math.round(pct * 100)}%`;
}

// Balance sheet reconciliations

export type RecStatus = 'not_started' | 'preparing' | 'difference' | 'awaiting_review' | 'reconciled';

export const REC_STATUS_LABEL: Record<RecStatus, string> = {
  not_started: 'Not started',
  preparing: 'Preparing',
  difference: 'Difference',
  awaiting_review: 'Awaiting review',
  reconciled: 'Reconciled',
};

/** Difference = GL balance − Support balance; null until support is entered. */
export function difference(rec: Pick<Reconciliation, 'glBalance' | 'supportBalance'>): number | null {
  if (rec.supportBalance === null) return null;
  return Math.round((rec.glBalance - rec.supportBalance) * 100) / 100;
}

/** Flagged when |Difference| is above the materiality threshold. */
export function hasDifference(rec: Pick<Reconciliation, 'glBalance' | 'supportBalance'>, threshold: number): boolean {
  const diff = difference(rec);
  return diff !== null && Math.abs(diff) > threshold;
}

/**
 * Reconciled when |Difference| ≤ threshold and both preparer and reviewer
 * have signed.
 */
export function recStatus(rec: Reconciliation, threshold: number): RecStatus {
  if (rec.supportBalance === null) return rec.ownerId ? 'preparing' : 'not_started';
  if (hasDifference(rec, threshold)) return 'difference';
  if (!rec.preparerId) return 'preparing';
  if (!rec.reviewerId) return 'awaiting_review';
  return 'reconciled';
}

/**
 * A person's work now: open tasks due by the as-of date that they own or
 * back up, and tasks with steps waiting for their review.
 */
export function myTasks(views: readonly TaskView[], userId: string, asOf: string): TaskView[] {
  return views.filter(
    (v) =>
      v.status !== 'complete' &&
      ((v.due <= asOf && (v.task.ownerId === userId || v.task.backupId === userId)) ||
        (v.task.reviewerId === userId && v.steps.some(awaitingReview))),
  );
}
