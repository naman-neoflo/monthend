import { useSnackbar } from '@neofloai/atoms';
import { useCallback } from 'react';

import type { Action } from '../state/closureContext';
import { useClosure } from '../state/useClosure';

/**
 * Runs a change and says how it went: the success message when given, the
 * refusal reason when the rules stop it. Returns whether it went through.
 */
export function useRun() {
  const { act } = useClosure();
  const { success, error } = useSnackbar();
  return useCallback(
    <A extends unknown[]>(done: string | null, fn: Action<A>, ...args: A): boolean => {
      const out = act(fn, ...args);
      if (!out.ok) error(out.error ?? 'Not allowed.');
      else if (out.info ?? done) success(out.info ?? done ?? '');
      return out.ok;
    },
    [act, success, error],
  );
}
