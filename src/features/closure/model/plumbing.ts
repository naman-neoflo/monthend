import { formatMonthYear } from '@/shared/lib/workday';

import { nextId } from './ids';
import { userById } from './people';
import type { AuditEvent, ClosureState, Ctx, Period, Result, Step, Task } from './types';

// Shared by every change: results, the audit log and the period helpers.

export function ok(state: ClosureState, info?: string): Result {
  return info ? { ok: true, state, info } : { ok: true, state };
}

export function no(state: ClosureState, error: string): Result {
  return { ok: false, state, error };
}

export function activePeriod(state: Pick<ClosureState, 'periods' | 'activePeriodId'>): Period {
  const p = state.periods.find((x) => x.id === state.activePeriodId) ?? state.periods[0];
  if (!p) throw new Error('No period');
  return p;
}

/** Appends to the audit log. The log is never edited or trimmed. */
export function log(
  state: ClosureState,
  ctx: Ctx,
  e: Pick<AuditEvent, 'action' | 'itemType' | 'item'> & Partial<Pick<AuditEvent, 'oldValue' | 'newValue' | 'periodId'>>,
): ClosureState {
  const event: AuditEvent = {
    id: nextId('a', ctx),
    periodId: e.periodId ?? state.activePeriodId,
    at: ctx.at,
    userId: ctx.by,
    action: e.action,
    itemType: e.itemType,
    item: e.item,
    oldValue: e.oldValue ?? '',
    newValue: e.newValue ?? '',
  };
  return { ...state, audit: [...state.audit, event] };
}

export function setPeriod(state: ClosureState, period: Period): ClosureState {
  return { ...state, periods: state.periods.map((p) => (p.id === period.id ? period : p)) };
}

/**
 * Every edit to a period goes through here: a locked period refuses it,
 * and the refused attempt is logged.
 */
export function editPeriod(state: ClosureState, ctx: Ctx, what: string, item: string): Result | null {
  const period = activePeriod(state);
  if (period.status === 'locked') {
    const logged = log(state, ctx, { action: 'Edit refused', itemType: 'Period', item, newValue: `${what}: ${formatMonthYear(period.monthEnd)} is locked` });
    return no(logged, `${formatMonthYear(period.monthEnd)} is locked. Unlock it before making changes.`);
  }
  if (!userById(state.users, ctx.by)?.active) return no(state, 'Pick an active profile to make changes.');
  return null;
}

export function findTask(period: Period, ref: string): Task | undefined {
  return period.tasks.find((t) => t.ref === ref);
}

export function findStep(period: Period, ref: string): Step | undefined {
  return period.steps.find((s) => s.ref === ref);
}

export function withStep(period: Period, ref: string, fn: (s: Step) => Step): Period {
  return { ...period, steps: period.steps.map((s) => (s.ref === ref ? fn(s) : s)) };
}

export function withTask(period: Period, ref: string, fn: (t: Task) => Task): Period {
  return { ...period, tasks: period.tasks.map((t) => (t.ref === ref ? fn(t) : t)) };
}

/** The Controller who runs this close: the period owner. */
export function controllerOf(state: ClosureState, period: Period): string {
  return period.ownerId || (state.users.find((u) => u.role === 'Controller' && u.active)?.id ?? '');
}
