import { pathTo, paths } from '@/shared/config/paths';

/** Where a notice's link opens. */
export function noticeTarget(link: string): string {
  if (link.startsWith('task:')) return pathTo(paths.task, { ref: link.slice(5) });
  if (link.startsWith('rec:')) return `${paths.reconciliations}?account=${link.slice(4)}`;
  if (link === 'my-tasks') return paths.myTasks;
  if (link === 'setup') return paths.setup;
  if (link === 'archive') return paths.archive;
  return paths.dashboard;
}
