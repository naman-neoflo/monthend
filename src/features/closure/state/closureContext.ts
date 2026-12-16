import { createContext } from 'react';

import type { TaskView, Tally } from '../model/status';
import type { ClosureState, Ctx, Period, Reconciliation, Result, User } from '../model/types';

export interface ActOutcome {
  ok: boolean;
  error?: string | undefined;
  /** What a change did, when the model says (e.g. how many reminders went out). */
  info?: string | undefined;
}

export type Action<A extends unknown[]> = (state: ClosureState, ctx: Ctx, ...args: A) => Result;

export interface ClosureValue {
  state: ClosureState;
  period: Period;
  user: User | undefined;
  /** The status as-of date: setup's, or today. */
  asOf: string;
  /** Real calendar today. */
  today: string;
  closeDay: number;
  locked: boolean;
  /** The tasks this profile sees: every task for the Controller, CFO and auditor, else only their own. */
  views: TaskView[];
  /** Every task in the period, whoever is looking (calendar and setup). */
  allViews: TaskView[];
  /** The reconciliations this profile sees. */
  recs: Reconciliation[];
  /** True when the profile sees only its own work. */
  scoped: boolean;
  /** True when the period is a Draft and this profile is not the Controller: nothing to see yet. */
  hidden: boolean;
  totals: Tally;
  /** Runs a model change as the signed-in user and keeps the result, refused attempts' logs included. */
  act: <A extends unknown[]>(fn: Action<A>, ...args: A) => ActOutcome;
  /** Works out what a change would do, without keeping it (for "who is affected" previews). */
  simulate: <A extends unknown[]>(fn: Action<A>, ...args: A) => Result;
  /** Acts as another person from here on; the prototype has no sign-in. */
  switchUser: (userId: string) => void;
  switchPeriod: (id: string) => void;
  /** Marks the profile's notices read: these ids, or all. */
  markRead: (ids?: readonly string[]) => void;
}

export const ClosureContext = createContext<ClosureValue | null>(null);
