import { createContext } from 'react';

import type { TaskView, Tally } from '../model/status';
import type { ClosureState, Ctx, Period, Result, User } from '../model/types';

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
  views: TaskView[];
  totals: Tally;
  /** Runs a model change as the signed-in user and keeps the result, refused attempts' logs included. */
  act: <A extends unknown[]>(fn: Action<A>, ...args: A) => ActOutcome;
  signIn: (userId: string) => void;
  signOut: () => void;
  switchPeriod: (id: string) => void;
  markRead: () => void;
}

export const ClosureContext = createContext<ClosureValue | null>(null);
