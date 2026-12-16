import { assignment } from './people';
import type { Account, Reconciliation, RoleAssignment, Task, User } from './types';

/**
 * Who sees what. The Controller, the CFO and the external auditor see the
 * whole close; everyone else sees only their own work: the tasks they own,
 * back up or review, and the accounts they own, prepare or review, or that
 * belong to their owner role (Tax sees 2400 and 2410).
 */
export function seesEverything(user: User | undefined): boolean {
  return user?.role === 'Controller' || user?.role === 'CFO' || user?.role === 'Viewer';
}

export function taskInScope(user: User | undefined, task: Pick<Task, 'ownerId' | 'backupId' | 'reviewerId'>): boolean {
  if (seesEverything(user)) return true;
  if (!user) return false;
  return task.ownerId === user.id || task.backupId === user.id || task.reviewerId === user.id;
}

export function recInScope(user: User | undefined, rec: Reconciliation, account: Account | undefined, roles: readonly RoleAssignment[]): boolean {
  if (seesEverything(user)) return true;
  if (!user) return false;
  if (rec.ownerId === user.id || rec.preparerId === user.id || rec.reviewerId === user.id) return true;
  const role = account?.ownerRole ? assignment(roles, account.ownerRole) : undefined;
  return role !== undefined && (role.primaryId === user.id || role.backupId === user.id);
}

/** An audit item ref (a task, a step or an account) the user can see. */
export function auditItemInScope(item: string, taskRefs: ReadonlySet<string>, accounts: ReadonlySet<string>): boolean {
  if (accounts.has(item)) return true;
  if (taskRefs.has(item)) return true;
  const task = item.split('.').slice(0, 2).join('.');
  return taskRefs.has(task);
}
