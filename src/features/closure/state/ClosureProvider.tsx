import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { activePeriod, closePosition, switchPeriod as withPeriod } from '../model/actions';
import { markRead } from '../model/notices';
import { isController } from '../model/people';
import { recInScope, seesEverything, taskInScope } from '../model/scope';
import { tally, taskViews } from '../model/status';
import type { ClosureState, Ctx, Result } from '../model/types';
import { ClosureContext } from './closureContext';
import type { Action, ActOutcome, ClosureValue } from './closureContext';
import { initialState } from './initialState';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Who and when for a change: the current profile, on the period's as-of date at the real time of day. */
function ctxFor(cur: ClosureState): Ctx {
  const day = activePeriod(cur).asOf ?? localToday();
  const now = new Date();
  return { by: cur.currentUserId, today: day, at: `${day}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` };
}

/**
 * Holds the close in React state, seeded from the mocks. A reload puts the
 * demo back to December 2026 as of Jan 5, 2027.
 *
 * The clock follows the period's status as-of date, so work done in the
 * demo is stamped on that day (at the real time of day).
 */
export function ClosureProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ClosureState>(initialState);
  const ref = useRef(state);
  useLayoutEffect(() => {
    ref.current = state;
  }, [state]);
  const today = localToday();

  const simulate = useCallback(<A extends unknown[]>(fn: Action<A>, ...args: A): Result => {
    const cur = ref.current;
    return fn(cur, ctxFor(cur), ...args);
  }, []);

  const act = useCallback(<A extends unknown[]>(fn: Action<A>, ...args: A): ActOutcome => {
    const cur = ref.current;
    const result = fn(cur, ctxFor(cur), ...args);
    if (result.state !== cur) {
      ref.current = result.state;
      setState(result.state);
    }
    return result.ok ? { ok: true, info: result.info } : { ok: false, error: result.error };
  }, []);

  const value = useMemo<ClosureValue>(() => {
    const period = activePeriod(state);
    const { asOf, day } = closePosition(state, period, today);
    const allViews = taskViews(period, state.holidays, asOf);
    const user = state.users.find((u) => u.id === state.currentUserId);
    // A Draft is the Controller's until it is published.
    const hidden = period.status === 'draft' && !isController(user);
    const views = hidden ? [] : allViews.filter((v) => taskInScope(user, v.task));
    const recs = hidden ? [] : period.recs.filter((r) => recInScope(user, r, state.accounts.find((a) => a.number === r.accountNumber), state.roles));
    return {
      state,
      period,
      user,
      allViews,
      recs,
      scoped: !seesEverything(user),
      hidden,
      asOf,
      today,
      closeDay: day,
      locked: period.status === 'locked',
      views,
      totals: tally(views),
      act,
      simulate,
      switchUser: (userId) => setState((s) => ({ ...s, currentUserId: userId })),
      switchPeriod: (id) => setState((s) => withPeriod(s, id)),
      markRead: (ids) => setState((s) => markRead(s, s.currentUserId, ctxFor(s).at, ids)),
    };
  }, [state, today, act, simulate]);

  return <ClosureContext.Provider value={value}>{children}</ClosureContext.Provider>;
}
