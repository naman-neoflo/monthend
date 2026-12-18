import { canSeePath, homeFor } from '../model/access';
import { myTasks, periodLabel, reviewQueue } from '../model/close';
import { useClose } from './useClose';

/** What the app shell shows about the close: the rail's badges and labels, and which screens this person may open (A-02). */
export function useShell(): { counts: { tasks: number; reviews: number }; periodText: string; external: boolean; canSee: (path: string) => boolean; home: string } {
  const { state, period, user } = useClose();
  const tasks = myTasks(state, period, user.id).filter((t) => t.review === 'Open' || t.review === 'Sent back' || t.review === 'Reopened').length;
  const reviews = reviewQueue(state, period, user.id).length;
  return { counts: { tasks, reviews }, periodText: periodLabel(period).toUpperCase(), external: user.role === 'External', canSee: (path: string) => canSeePath(user, path), home: homeFor(user) };
}
