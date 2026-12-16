import { isQuarterEnd, isYearEnd, periodKey } from './calendar';
import { resolveOwner, resolveReviewer } from './people';
import type { Account, Period, RoleAssignment, Scope, Step, StepTemplate, Task, TaskDependency, TaskTemplate, User } from './types';

export function periodId(monthEnd: string): string {
  return `p-${periodKey(monthEnd)}`;
}

/** Whether a template item applies in a period with these flags. */
export function inScope(scope: Scope, flags: { isQuarterEnd: boolean; isYearEnd: boolean }): boolean {
  if (scope === 'always') return true;
  if (scope === 'quarter') return flags.isQuarterEnd || flags.isYearEnd;
  return flags.isYearEnd;
}

export function newTask(template: TaskTemplate, roles: readonly RoleAssignment[], users: readonly User[]): Task {
  const { ownerId, backupId } = resolveOwner(template.owner, roles);
  return {
    ...template,
    ownerId,
    backupId,
    reviewerId: resolveReviewer(template, ownerId, users),
    evidenceRef: '',
    comments: '',
  };
}

export function newStep(template: StepTemplate): Step {
  return { ...template, status: 'not_started', evidenceRef: '', comments: '' };
}

interface BuildInput {
  monthEnd: string;
  ownerId: string;
  taskTemplates: readonly TaskTemplate[];
  stepTemplates: readonly StepTemplate[];
  accounts: readonly Account[];
  roles: readonly RoleAssignment[];
  users: readonly User[];
  dependencies: readonly TaskDependency[];
}

/**
 * A fresh period from the template, as a Draft only the Controller sees:
 * every task and step that applies, every status Not Started, no sign-offs,
 * a reconciliation per account with no balances yet, and the hand-off map.
 */
export function buildPeriod(input: BuildInput): Period {
  const flags = { isQuarterEnd: isQuarterEnd(input.monthEnd), isYearEnd: isYearEnd(input.monthEnd) };
  const tasks = input.taskTemplates.filter((t) => inScope(t.scope, flags));
  const refs = new Set(tasks.map((t) => t.ref));
  return {
    id: periodId(input.monthEnd),
    monthEnd: input.monthEnd,
    asOf: null,
    ownerId: input.ownerId,
    status: 'draft',
    acknowledgements: [],
    ...flags,
    tasks: tasks.map((t) => newTask(t, input.roles, input.users)),
    steps: input.stepTemplates.filter((s) => refs.has(s.taskRef) && inScope(s.scope, flags)).map(newStep),
    recs: input.accounts.map((a) => ({ accountNumber: a.number, glBalance: 0, supportBalance: null, openItems: '' })),
    evidence: [],
    comments: [],
    dependencies: input.dependencies.filter((d) => refs.has(d.taskRef) && refs.has(d.predecessorRef)),
  };
}
