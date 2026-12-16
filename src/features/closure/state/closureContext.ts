import { createContext } from 'react';

import type { TaskView, Tally } from '../model/status';
import type { ClosureState, Ctx, Period, Reconciliation, Result, User } from '../model/types';

export interface ActOutcome {
  ok: boolean;
  error?: string | undefined;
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
  totals: Tally;
  /** Runs a model change as the signed-in user and keeps the result, refused attempts' logs included. */
  act: <A extends unknown[]>(fn: Action<A>, ...args: A) => ActOutcome;
  /** Acts as another person from here on; the prototype has no sign-in. */
  switchUser: (userId: string) => void;
  switchPeriod: (id: string) => void;
  markRead: () => void;
}

export const ClosureContext = createContext<ClosureValue | null>(null);
