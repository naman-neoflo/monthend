import { ArchiveIcon, BellIcon, CalendarBlankIcon, CheckSquareIcon, ListChecksIcon, ScalesIcon, SquaresFourIcon } from '@neofloai/atoms/icons';
import type { ComponentType } from 'react';

import { paths } from '@/shared/config/paths';
import type { AppPath } from '@/shared/config/paths';

export interface NavItem {
  label: string;
  path: AppPath;
  Icon: ComponentType<{ size?: number }>;
  /** Also selected on the pages under it. */
  nested?: boolean;
}

/** The rail's rows, in order. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', path: paths.dashboard, Icon: SquaresFourIcon },
  { label: 'My tasks', path: paths.myTasks, Icon: CheckSquareIcon },
  { label: 'Close checklist', path: paths.checklist, Icon: ListChecksIcon, nested: true },
  { label: 'BS reconciliations', path: paths.reconciliations, Icon: ScalesIcon },
  { label: 'Close calendar & setup', path: paths.setup, Icon: CalendarBlankIcon, nested: true },
  { label: 'Notifications', path: paths.notifications, Icon: BellIcon },
  { label: 'Archive & audit trail', path: paths.archive, Icon: ArchiveIcon },
];
