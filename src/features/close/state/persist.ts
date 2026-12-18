import type { CloseState } from '../model/types';

/**
 * Saves the demo in the browser so a refresh keeps the work and the chosen
 * profile (change request A-01). The only file allowed browser storage; a
 * new VERSION discards saves made by an older build of the demo.
 */
const KEY = 'month-end-close-demo';
const VERSION = 'v1-cr1-2026-12-18b';

interface Saved {
  version: string;
  userId: string;
  state: CloseState;
}

function isSaved(x: unknown): x is Saved {
  return typeof x === 'object' && x !== null && 'version' in x && x.version === VERSION && 'userId' in x && typeof x.userId === 'string' && 'state' in x && typeof x.state === 'object' && x.state !== null;
}

/** The saved demo, if this browser has one from this build. */
export function loadSaved(): { state: CloseState; userId: string } | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const data: unknown = JSON.parse(raw);
    return isSaved(data) ? { state: data.state, userId: data.userId } : undefined;
  } catch {
    return undefined;
  }
}

/** Saves the demo; a full browser store only means the next refresh starts from the last save. */
export function saveDemo(state: CloseState, userId: string): void {
  try {
    const saved: Saved = { version: VERSION, userId, state };
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: keep working in memory.
  }
}

export function clearSaved(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing saved to clear.
  }
}
