import { paths } from '@/shared/config/paths';

import { backupFor, userById } from './close';
import type { CloseState, CloseTask, User } from './types';

/**
 * Who may see what (change request A-02). The menu, every page and every
 * task link read these rules, so hiding a link is never the only guard.
 */
export type Persona = 'maker' | 'checker' | 'controller' | 'cfo' | 'audit' | 'it' | 'external';

export function persona(u: User): Persona {
  switch (u.role) {
    case 'Controller':
      return 'controller';
    case 'CFO':
      return 'cfo';
    case 'Senior accountant':
      return 'checker';
    case 'Internal audit':
      return 'audit';
    case 'ERP / IT':
      return 'it';
    case 'External':
      return 'external';
    default:
      return 'maker';
  }
}

/** Roles that may be named checker on an account. */
export function isCheckerRole(u: User | undefined): boolean {
  return u?.role === 'Senior accountant';
}

/** Roles that prepare checklist points. */
export function isMakerRole(u: User | undefined): boolean {
  return u?.role === 'Staff accountant' || u?.role === 'FP&A' || u?.role === 'Senior accountant' || u?.role === 'Internal audit';
}

const ALL: readonly Persona[] = ['maker', 'checker', 'controller', 'cfo', 'audit', 'it', 'external'];

/** Each screen and the personas that reach it (the table in A-02). */
const SCREENS: Record<string, readonly Persona[]> = {
  [paths.dashboard]: ['maker', 'checker', 'controller', 'cfo', 'audit'],
  [paths.myTasks]: ['maker', 'checker', 'controller', 'cfo'],
  [paths.toReview]: ['checker', 'controller', 'cfo'],
  [paths.checklist]: ['maker', 'checker', 'controller', 'cfo', 'audit'],
  [paths.suggestions]: ['checker', 'controller', 'cfo', 'audit'],
  [paths.dataInbox]: ['maker', 'checker', 'controller', 'cfo', 'audit', 'it'],
  [paths.finalReview]: ['checker', 'controller', 'cfo', 'audit'],
  [paths.balanceSheet]: ['checker', 'controller', 'cfo', 'audit'],
  [paths.profitLoss]: ['checker', 'controller', 'cfo', 'audit'],
  [paths.runs]: ['controller', 'cfo', 'audit', 'it'],
  [paths.auditLogs]: ['controller', 'cfo', 'audit', 'it'],
  [paths.shared]: ['controller', 'cfo', 'audit', 'external'],
  [paths.settings]: ['checker', 'controller', 'cfo', 'audit', 'it'],
  [paths.notifications]: ['maker', 'checker', 'controller', 'cfo', 'audit', 'it'],
  '/review': ['checker', 'controller', 'cfo'],
};

/** Every link to a head opens it in the Checklist tab, expanded (C-01). */
export function taskLink(taskId: string, from?: 'my-tasks' | 'to-review'): string {
  return `${paths.checklist}?task=${encodeURIComponent(taskId)}${from ? `&from=${from}` : ''}`;
}

/** Whether this person may open the screen at `pathname`. */
export function canSeePath(u: User, pathname: string): boolean {
  const key = pathname.startsWith('/review/') ? '/review' : pathname;
  const who = SCREENS[key] ?? ALL;
  return who.includes(persona(u));
}

/** Where a person lands when they open the app or a screen they may not see. */
export function homeFor(u: User): string {
  const p = persona(u);
  if (p === 'external') return paths.shared;
  if (p === 'it') return paths.dataInbox;
  return paths.dashboard;
}

/** Settings tabs this person sees, and whether they may change anything there. */
export function settingsTabs(u: User): { tabs: readonly SettingsTab[]; edit: boolean } {
  const p = persona(u);
  if (p === 'controller') return { tabs: ['organization', 'rules', 'data', 'history', 'notifications'], edit: true };
  if (p === 'cfo' || p === 'audit') return { tabs: ['organization', 'rules', 'data', 'history', 'notifications'], edit: false };
  if (p === 'it') return { tabs: ['organization', 'data', 'notifications'], edit: true };
  return { tabs: ['notifications'], edit: false };
}

export type SettingsTab = 'organization' | 'rules' | 'data' | 'history' | 'notifications';

/** Only the Controller and ERP / IT add, edit or deactivate users. */
export function canManageUsers(u: User): boolean {
  const p = persona(u);
  return p === 'controller' || p === 'it';
}

/** Read-only personas: they see but never change the checklist. */
export function readOnly(u: User): boolean {
  const p = persona(u);
  return p === 'cfo' || p === 'audit' || p === 'it' || p === 'external';
}

/**
 * Opening a head by link: its maker, checker, their backups, the team's
 * manager, the Controller, the CFO and internal audit (read-only).
 */
export function canOpenTask(state: CloseState, userId: string, t: CloseTask): boolean {
  const u = userById(state, userId);
  if (!u) return false;
  const p = persona(u);
  if (p === 'controller' || p === 'cfo' || p === 'audit') return true;
  if (p === 'it' || p === 'external') return false;
  if (t.makerId === userId || t.checkerId === userId) return true;
  if (state.teams.some((team) => team.id === t.team && team.managerId === userId)) return true;
  const covers = backupFor(state, userId);
  return covers.includes(t.makerId) || covers.includes(t.checkerId);
}

/** Pull trial balance now: the Controller only. */
export function canPullTb(u: User): boolean {
  return persona(u) === 'controller';
}

/** Upload file: the Controller, GL accountants and anyone who owns an upload. */
export function canUpload(state: CloseState, u: User): boolean {
  const p = persona(u);
  if (p === 'controller' || p === 'it') return true;
  if (p === 'cfo' || p === 'audit' || p === 'external') return false;
  return u.teams.includes('gl') || state.uploads.some((d) => d.responsibleId === u.id || d.backupId === u.id) || p === 'checker';
}
