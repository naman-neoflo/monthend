import type { RoleAssignment, Task, TaskTemplate, User, UserRole } from './types';

/** Owner labels that name one role in full, though they contain a slash. */
const WHOLE_LABELS = new Set(['AP / AR Lead']);

/** Labels that are another role under a different name. */
const ALIASES: Record<string, string> = { 'GL Accountants': 'GL Accountant', AP: 'AP Accountant' };

function canonical(role: string): string {
  return ALIASES[role] ?? role;
}

/**
 * The roles an owner label names, primary first: "Treasury / GL Accountant"
 * is Treasury, backed up by GL Accountant.
 */
export function rolesOf(label: string): string[] {
  if (WHOLE_LABELS.has(label)) return [label];
  return label.split(' / ').map((r) => canonical(r.trim()));
}

export function assignment(roles: readonly RoleAssignment[], role: string): RoleAssignment | undefined {
  return roles.find((r) => r.role === role);
}

/**
 * Resolves an owner label to people: the primary role's person owns the
 * task; the backup is the second role's person, or the primary role's
 * backup when the label names one role.
 */
export function resolveOwner(label: string, roles: readonly RoleAssignment[]): { ownerId: string; backupId: string } {
  const [first, second] = rolesOf(label);
  const primary = first ? assignment(roles, first) : undefined;
  const backupRole = second ? assignment(roles, second) : undefined;
  return {
    ownerId: primary?.primaryId ?? '',
    backupId: backupRole?.primaryId ?? primary?.backupId ?? '',
  };
}

/**
 * Who reviews a task: the Controller, unless the Controller owns it — then
 * the senior reviewer, or the CFO for the CFO sign-off task.
 */
export function resolveReviewer(
  template: Pick<TaskTemplate, 'owner'>,
  ownerId: string,
  users: readonly User[],
): string {
  const controller = users.find((u) => u.role === 'Controller' && u.active);
  const cfo = users.find((u) => u.role === 'CFO' && u.active);
  const reviewer = users.find((u) => u.role === 'Reviewer' && u.active);
  if (template.owner.includes('CFO') && cfo) return cfo.id;
  if (controller && controller.id !== ownerId) return controller.id;
  return reviewer?.id ?? cfo?.id ?? '';
}

export function userById(users: readonly User[], id: string | undefined): User | undefined {
  return id ? users.find((u) => u.id === id) : undefined;
}

/** "M. Garcia" */
export function shortName(users: readonly User[], id: string | undefined): string {
  const u = userById(users, id);
  if (!u) return '—';
  const [first, ...rest] = u.name.split(' ');
  return `${(first ?? '').slice(0, 1)}. ${rest.join(' ')}`;
}

/** Roles that can sign as reviewer. */
export const REVIEW_ROLES: ReadonlySet<UserRole> = new Set(['Controller', 'Reviewer', 'CFO']);

/** The task's owner and backup work its steps; the Controller can work any. */
export function canWork(user: User | undefined, task: Pick<Task, 'ownerId' | 'backupId' | 'ref'>): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'Controller') return true;
  if (user.role === 'Viewer') return false;
  if (user.role === 'CFO') return task.ref === '6.6';
  return user.id === task.ownerId || user.id === task.backupId;
}

export function canReview(user: User | undefined): boolean {
  return Boolean(user?.active && REVIEW_ROLES.has(user.role));
}

export function isController(user: User | undefined): boolean {
  return user?.role === 'Controller';
}

/** Preparers and the Controller can work reconciliations; viewers and the CFO read them. */
export function canPrepareRecs(user: User | undefined): boolean {
  return Boolean(user?.active && (user.role === 'Preparer' || user.role === 'Controller' || user.role === 'Reviewer'));
}
