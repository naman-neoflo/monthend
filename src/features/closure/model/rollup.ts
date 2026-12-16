import type { Period, Step, StepStatus } from './types';

export type TaskStatus = 'not_started' | 'in_progress' | 'complete';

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

export function stepsOf(period: Period, taskRef: string): Step[] {
  return period.steps.filter((s) => s.taskRef === taskRef).toSorted((a, b) => a.sortOrder - b.sortOrder);
}
