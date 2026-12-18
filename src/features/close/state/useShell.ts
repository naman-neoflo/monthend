import { myTasks, naQueue, periodLabel, reviewQueue } from '../model/close';
import { useClose } from './useClose';

/** What the app shell shows about the close: the rail's counts and labels, and which rows this person has. */
export function useShell(): { taskCount: number; periodText: string; external: boolean; it: boolean } {
  const { state, period, user } = useClose();
  const mine = myTasks(state, period, user.id).filter((t) => t.review === 'Open' || t.review === 'Sent back' || t.review === 'Reopened').length;
  const reviews = reviewQueue(state, period, user.id).length + naQueue(state, period, user.id).length;
  return { taskCount: mine + reviews, periodText: periodLabel(period).toUpperCase(), external: user.role === 'External', it: user.role === 'ERP / IT' };
}
