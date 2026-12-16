import { useContext } from 'react';

import { ClosureContext } from './closureContext';
import type { ClosureValue } from './closureContext';

export function useClosure(): ClosureValue {
  const value = useContext(ClosureContext);
  if (!value) throw new Error('useClosure must be used inside ClosureProvider');
  return value;
}
