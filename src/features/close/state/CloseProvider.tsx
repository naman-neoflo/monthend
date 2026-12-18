import { useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { currentPeriod, userById } from '../model/close';
import type { CloseState, Result } from '../model/types';
import { CloseContext } from './CloseContext';
import { buildSeed } from './seed';

const DEFAULT_USER = 'mchen';

/**
 * Holds the whole close in React state, seeded by replaying the November
 * close up to BD+3 morning. Every change goes through a pure model
 * function; a reload starts the demo again.
 */
export function CloseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CloseState>(buildSeed);
  const [userId, setUserId] = useState(DEFAULT_USER);
  const ref = useRef(state);
  const userRef = useRef(userId);

  const switchUser = useCallback((id: string) => {
    userRef.current = id;
    setUserId(id);
  }, []);

  const run = useCallback((change: (s: CloseState, uid: string) => Result): Result => {
    const r = change(ref.current, userRef.current);
    if (r.ok) {
      ref.current = r.state;
      setState(r.state);
    }
    return r;
  }, []);

  const update = useCallback((change: (s: CloseState, uid: string) => CloseState) => {
    const next = change(ref.current, userRef.current);
    ref.current = next;
    setState(next);
  }, []);

  const reset = useCallback(() => {
    const s = buildSeed();
    ref.current = s;
    setState(s);
    userRef.current = DEFAULT_USER;
    setUserId(DEFAULT_USER);
  }, []);

  const value = useMemo(() => {
    const user = userById(state, userId) ?? state.users[0];
    if (!user) throw new Error('No users in the close.');
    return { state, user, period: currentPeriod(state), switchUser, run, update, reset };
  }, [state, userId, switchUser, run, update, reset]);

  return <CloseContext.Provider value={value}>{children}</CloseContext.Provider>;
}
