import { addDays } from './calendar';
import { canManageUsers, isCheckerRole, isMakerRole } from './access';
import { consolidated, controllerId, currentPeriod, liveTasks, nameOf, pointDone, userById } from './close';
import { notify, withAudit } from './records';
import type { CloseState, Company, Result, Role, TeamId, User } from './types';

const ok = (state: CloseState, info?: string): Result => (info ? { ok: true, state, info } : { ok: true, state });
const fail = (error: string): Result => ({ ok: false, error });

/** What the Add user and Edit user forms send (C-02, C-03). */
export interface UserInput {
  name: string;
  email: string;
  title: string;
  role: Role;
  teams: TeamId[];
  backupId?: string | undefined;
  startDate: string;
  endDate?: string | undefined;
  mfa: boolean;
}

/** Roles offered by Add user, with what each one does. */
export const ROLE_OPTIONS: readonly { role: Role; label: string }[] = [
  { role: 'Staff accountant', label: 'Staff accountant (maker)' },
  { role: 'Senior accountant', label: 'Senior accountant (checker)' },
  { role: 'Controller', label: 'Controller' },
  { role: 'CFO', label: 'CFO' },
  { role: 'FP&A', label: 'FP&A (maker)' },
  { role: 'Internal audit', label: 'Internal audit' },
  { role: 'ERP / IT', label: 'ERP / IT' },
  { role: 'External', label: 'External (tax, legal or external auditor)' },
];

/** Teams that run this month: Intercompany only when two or more companies are in the close. */
export function activeTeams(state: CloseState): TeamId[] {
  const multi = consolidated(state, currentPeriod(state));
  return state.teams.filter((t) => t.id !== 'intercompany' || multi).map((t) => t.id);
}

/** Teams that would be left without a maker or a checker. */
export function coverageGaps(state: CloseState): string[] {
  const out: string[] = [];
  for (const id of activeTeams(state)) {
    const team = state.teams.find((t) => t.id === id);
    const members = state.users.filter((u) => u.active && u.teams.includes(id));
    if (!members.some((u) => isMakerRole(u) && u.role !== 'Senior accountant') && !members.some((u) => u.role === 'Senior accountant' && liveTasks(currentPeriod(state)).some((t) => t.team === id && t.makerId === u.id))) out.push(`${team?.name ?? id} has no maker`);
    if (!members.some(isCheckerRole)) out.push(`${team?.name ?? id} has no checker`);
  }
  return out;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('');
}

function idFor(state: CloseState, name: string): string {
  const parts = name.toLowerCase().replace(/[^a-z ]/g, '').split(/\s+/).filter(Boolean);
  const stem = `${parts[0]?.[0] ?? 'u'}${parts.at(-1) ?? 'user'}`;
  let id = stem;
  let n = 2;
  while (state.users.some((u) => u.id === id)) id = `${stem}${n++}`;
  return id;
}

const PREPARES: ReadonlySet<Role> = new Set<Role>(['Staff accountant', 'Senior accountant', 'FP&A']);

/** The checks every save runs: the rules in C-02 and C-03. */
function check(state: CloseState, input: UserInput, selfId?: string): string | undefined {
  if (!input.name.trim()) return 'Enter a name.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) return 'Enter a valid email address.';
  if (state.users.some((u) => u.id !== selfId && u.email.toLowerCase() === input.email.trim().toLowerCase())) return 'Someone already uses that email address.';
  if (PREPARES.has(input.role) && input.teams.length === 0) return 'Pick at least one team.';
  if (PREPARES.has(input.role) && !input.backupId) return 'Pick a backup: every maker and checker needs one.';
  if (input.backupId) {
    const b = userById(state, input.backupId);
    if (!b?.active) return 'The backup must be an active user.';
    if (input.backupId === selfId) return 'A person cannot be their own backup.';
    if (input.role === 'Internal audit' && b.role !== 'Internal audit' && b.role !== 'Controller' && b.role !== 'CFO') return 'Internal audit cannot have a finance preparer as backup.';
    // A maker's backup works in the same team; a checker's backup is any other checker (it reviews, it does not prepare).
    if (PREPARES.has(input.role) && input.role !== 'Senior accountant' && !b.teams.some((t) => input.teams.includes(t))) return `${b.name} is not in the same team. Pick a backup from the same team.`;
    if (input.role === 'Senior accountant' && b.role !== 'Senior accountant') return 'A checker’s backup must also hold a checker role.';
  }
  if (input.role === 'External') {
    if (!input.endDate) return 'External users need an end date.';
    if (input.endDate < input.startDate) return 'The end date is before the start date.';
    if (input.endDate > addDays(input.startDate, 90)) return 'External access lasts at most 90 days.';
    if (!input.mfa) return 'External users must use MFA.';
  }
  return undefined;
}

function invite(state: CloseState, u: User, byId: string): CloseState {
  const seq = state.seq + 1;
  return {
    ...state,
    seq,
    emails: [
      ...state.emails,
      {
        id: `E-${seq}`,
        userId: u.id,
        at: state.now,
        subject: `You are invited to the month-end close`,
        lines: [`${nameOf(state, byId)} added you as ${u.title} (${u.role}).`, u.endDate ? `Access from ${u.startDate} to ${u.endDate}.` : `Access from ${u.startDate}.`, u.mfa ? 'Sign in with your company account and MFA.' : 'Sign in with your company account.'],
        kind: 'Task assigned',
      },
    ],
  };
}

/**
 * Settings > Users and roles > Add user. External users wait for the
 * Controller's approval unless the Controller adds them; everyone gets an
 * invitation email.
 */
export function addUser(state: CloseState, actorId: string, input: UserInput): Result {
  const actor = userById(state, actorId);
  if (!actor || !canManageUsers(actor)) return fail('Only the Controller and ERP / IT add users.');
  const err = check(state, input);
  if (err) return fail(err);
  const id = idFor(state, input.name);
  const needsApproval = input.role === 'External' && actor.role !== 'Controller';
  const user: User = {
    id,
    name: input.name.trim(),
    initials: initials(input.name),
    email: input.email.trim(),
    title: input.title.trim() || input.role,
    role: input.role,
    teams: input.role === 'External' || input.role === 'ERP / IT' ? [] : input.teams,
    checklistRole: input.role === 'Senior accountant' ? 'Checker' : PREPARES.has(input.role) ? 'Maker' : input.role === 'External' ? 'Shared items only' : input.role === 'ERP / IT' ? 'System screens; no prepare or approve rights' : input.role === 'Internal audit' ? 'Read-only' : input.role,
    backupId: input.backupId || undefined,
    active: true,
    inClose: PREPARES.has(input.role),
    startDate: input.startDate,
    endDate: input.endDate || undefined,
    mfa: input.mfa,
    pending: needsApproval || undefined,
  };
  let s: CloseState = { ...state, users: [...state.users, user] };
  s = withAudit(s, actorId, 'User', user.name, 'User added', '', `${user.role}${user.teams.length ? ` · ${user.teams.join(', ')}` : ''}${user.endDate ? ` · until ${user.endDate}` : ''}`);
  if (needsApproval) {
    s = notify(s, [controllerId(s)], 'Change approval', `Approve external user ${user.name}`, `${nameOf(s, actorId)} added ${user.name} (${user.title}) until ${user.endDate ?? ''}. They can sign in once you approve.`, '/settings?tab=organization');
    return ok(s, `${user.name} added. They can sign in once the Controller approves.`);
  }
  s = invite(s, user, actorId);
  return ok(s, `${user.name} added and invited by email.`);
}

/** The Controller approves an external user an ERP / IT admin added. */
export function approveUser(state: CloseState, actorId: string, id: string): Result {
  if (userById(state, actorId)?.role !== 'Controller') return fail('Only the Controller approves external users.');
  const u = userById(state, id);
  if (!u?.pending) return fail('Nothing to approve.');
  let s: CloseState = { ...state, users: state.users.map((x) => (x.id === id ? Object.assign({}, x, { pending: undefined }) : x)) };
  s = withAudit(s, actorId, 'User', u.name, 'External user approved', 'Pending', 'Active');
  s = invite(s, u, actorId);
  return ok(s, `${u.name} approved and invited.`);
}

/** Edit user: the same rules as Add, and no team may be left without a maker or checker. */
export function updateUser(state: CloseState, actorId: string, id: string, input: UserInput): Result {
  const actor = userById(state, actorId);
  if (!actor || !canManageUsers(actor)) return fail('Only the Controller and ERP / IT edit users.');
  const old = userById(state, id);
  if (!old) return fail('User not found.');
  const err = check(state, input, id);
  if (err) return fail(err);
  const next: User = Object.assign({}, old, {
    name: input.name.trim(),
    initials: initials(input.name),
    email: input.email.trim(),
    title: input.title.trim() || input.role,
    role: input.role,
    teams: input.role === 'External' || input.role === 'ERP / IT' ? [] : input.teams,
    backupId: input.backupId || undefined,
    startDate: input.startDate,
    endDate: input.endDate || undefined,
    mfa: input.mfa,
  });
  const s0: CloseState = { ...state, users: state.users.map((u) => (u.id === id ? next : u)) };
  const before = new Set(coverageGaps(state));
  const gaps = coverageGaps(s0).filter((g) => !before.has(g));
  if (gaps.length) return fail(`Not saved: ${gaps.join('; ')}. Every active team needs at least one maker and one checker.`);
  const open = liveTasks(currentPeriod(state)).filter((t) => t.checkerId === id && t.review !== 'Approved' && t.review !== 'Locked');
  if (old.role === 'Senior accountant' && input.role !== 'Senior accountant' && open.length) return fail(`${old.name} checks ${open.length} open heads. Move those reviews before removing the checker role.`);
  const s = withAudit(s0, actorId, 'User', next.name, 'User edited', `${old.role} · ${old.teams.join(', ')}`, `${next.role} · ${next.teams.join(', ')}`);
  return ok(s, `${next.name} saved.`);
}

/** Open work a person holds: heads they prepare with points left, and reviews waiting on them. */
export function openWork(state: CloseState, id: string) {
  const tasks = liveTasks(currentPeriod(state));
  return {
    maker: tasks.filter((t) => t.makerId === id && (t.points.some((p) => !pointDone(p)) || t.review === 'Open' || t.review === 'Sent back' || t.review === 'Reopened')),
    checker: tasks.filter((t) => t.checkerId === id && t.review !== 'Approved' && t.review !== 'Locked'),
  };
}

/**
 * Deactivate (never delete): each open head and review goes to the person
 * named in `handover`; history stays in the audit log.
 */
export function deactivateUser(state: CloseState, actorId: string, id: string, handover: Record<string, string>): Result {
  const actor = userById(state, actorId);
  if (!actor || !canManageUsers(actor)) return fail('Only the Controller and ERP / IT deactivate users.');
  const u = userById(state, id);
  if (!u) return fail('User not found.');
  if (id === actorId) return fail('You cannot deactivate yourself.');
  if (u.role === 'Controller' || u.role === 'CFO') return fail('Name a new Controller or CFO before deactivating this person.');
  const work = openWork(state, id);
  for (const t of work.maker) {
    const to = handover[`m:${t.id}`];
    if (!to) return fail(`Pick who takes over ${t.account} ${t.title}.`);
    if (to === t.checkerId) return fail(`${nameOf(state, to)} checks ${t.account}; maker and checker must differ.`);
  }
  for (const t of work.checker) {
    const to = handover[`c:${t.id}`];
    if (!to) return fail(`Pick who reviews ${t.account} ${t.title}.`);
    if (!isCheckerRole(userById(state, to))) return fail(`${nameOf(state, to)} does not hold a checker role.`);
    if (to === t.makerId) return fail(`${nameOf(state, to)} prepares ${t.account}; maker and checker must differ.`);
  }
  const s0: CloseState = {
    ...state,
    users: state.users.map((x) => (x.id === id ? Object.assign({}, x, { active: false, inClose: false }) : x.backupId === id ? Object.assign({}, x, { backupId: undefined }) : x)),
    periods: state.periods.map((p) =>
      p.id !== state.currentPeriodId
        ? p
        : {
            ...p,
            tasks: p.tasks.map((t) => {
              const mk = handover[`m:${t.id}`];
              const ck = handover[`c:${t.id}`];
              if (!mk && !ck) return t;
              return { ...t, makerId: mk ?? t.makerId, checkerId: ck ?? t.checkerId, history: [...t.history, { kind: 'reassign' as const, userId: actorId, at: state.now, comment: `${u.name} deactivated; handed over` }] };
            }),
          },
    ),
  };
  const before = new Set(coverageGaps(state));
  const gaps = coverageGaps(s0).filter((g) => !before.has(g));
  if (gaps.length) return fail(`Not saved: ${gaps.join('; ')}. Add or move someone into the team first.`);
  let s = withAudit(s0, actorId, 'User', u.name, 'User deactivated', 'Active', `Inactive; ${work.maker.length} heads and ${work.checker.length} reviews handed over`);
  const takers = [...new Set(Object.values(handover))];
  if (takers.length) s = notify(s, takers, 'Task assigned', `You take over work from ${u.name}`, `${u.name} was deactivated by ${nameOf(s, actorId)}. Open the checklist to see the heads now assigned to you.`, '/checklist');
  return ok(s, `${u.name} deactivated. ${work.maker.length + work.checker.length} items handed over.`);
}

/** Settings > Organization > Add company (C-04): Controller only, from the next close on. */
export interface CompanyInput {
  code: string;
  name: string;
  country: string;
  currency: string;
  parent?: string | undefined;
  inClose: boolean;
  materiality?: number | undefined;
  holidayCalendar: string;
  firstClose: string;
}

export function addCompany(state: CloseState, actorId: string, input: CompanyInput): Result {
  if (userById(state, actorId)?.role !== 'Controller') return fail('Only the Controller adds companies.');
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z]{2}-\d{2}$/.test(code)) return fail('Use a code like UK-02.');
  if (state.companies.some((c) => c.code === code)) return fail(`${code} already exists.`);
  if (!input.name.trim()) return fail('Enter the legal name.');
  if (!/^[A-Z]{3}$/.test(input.currency.trim().toUpperCase())) return fail('Use a three-letter currency code, like GBP.');
  const open = state.periods.filter((p) => p.status !== 'Locked' && p.tasks.length > 0).map((p) => p.monthEnd.slice(0, 7));
  const earliest = open.length ? open.toSorted().at(-1) ?? '' : '';
  if (input.firstClose <= earliest) return fail(`A company joins from the next close, never mid-close. Pick a month after ${earliest}.`);
  const c: Company = { code, name: input.name.trim(), country: input.country.trim(), currency: input.currency.trim().toUpperCase(), inClose: input.inClose, inventory: false, materiality: input.materiality, parent: input.parent || undefined, holidayCalendar: input.holidayCalendar, firstClose: input.firstClose };
  const seq = state.seq + 1;
  let s: CloseState = {
    ...state,
    seq,
    companies: [...state.companies, c],
    changes: [{ id: `CR-${seq}`, at: state.now, object: 'Organization', change: `Add company ${code}`, oldValue: '—', newValue: `${c.name} (${c.currency}) from ${c.firstClose}`, scope: 'Setting', requestedBy: actorId, approverId: actorId, status: 'Approved', decidedAt: state.now, apply: { kind: 'note' } }, ...state.changes],
  };
  s = withAudit(s, actorId, 'Company', code, 'Company added (Controller approved)', '', `${c.name} · ${c.currency} · in close ${c.inClose ? 'yes' : 'no'} · from ${c.firstClose}`);
  return ok(s, `${code} ${c.name} joins the close from ${c.firstClose}.${c.inClose ? ' Intercompany tasks and rules switch on from that month.' : ''}`);
}
