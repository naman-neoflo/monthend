import { createContext } from 'react';

import type { CloseState, Period, Result, User } from '../model/types';

export interface CloseContextValue {
  state: CloseState;
  /** The profile the demo is acting as. */
  user: User;
  /** The period chosen in the top bar. */
  period: Period;
  switchUser: (id: string) => void;
  /** Runs one model change as the current user; returns what happened. */
  run: (change: (state: CloseState, userId: string) => Result) => Result;
  /** A change that cannot fail (reading notices, choosing a period). */
  update: (change: (state: CloseState, userId: string) => CloseState) => void;
  /** Back to the seed data. */
  reset: () => void;
}

export const CloseContext = createContext<CloseContextValue | null>(null);
