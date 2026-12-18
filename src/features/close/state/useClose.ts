import { useContext } from 'react';

import { CloseContext } from './CloseContext';
import type { CloseContextValue } from './CloseContext';

/** The close's data and the actions that change it. */
export function useClose(): CloseContextValue {
  const ctx = useContext(CloseContext);
  if (!ctx) throw new Error('useClose must be used inside <CloseProvider>.');
  return ctx;
}
