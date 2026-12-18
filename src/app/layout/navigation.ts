import { ChartBarIcon, CheckSquareIcon, SealCheckIcon, ClockCounterClockwiseIcon, GearIcon, ListChecksIcon, LockIcon, ScalesIcon, ScrollIcon, ShareNetworkIcon, SquaresFourIcon, TrayIcon } from '@neofloai/atoms/icons';
import type { ComponentType } from 'react';

import { paths } from '@/shared/config/paths';
import type { AppPath } from '@/shared/config/paths';

export interface NavItem {
  label: string;
  path: AppPath;
  Icon: ComponentType<{ size?: number }>;
  /** Also selected on the pages under it. */
  nested?: boolean;
  /** Shows a count badge: open heads, or reviews waiting. */
  count?: 'tasks' | 'reviews';
}

export interface NavGroup {
  label: string;
  items: readonly NavItem[];
}

/** The rail's rows, grouped. */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Close',
    items: [
      { label: 'Dashboard', path: paths.dashboard, Icon: SquaresFourIcon },
      { label: 'My tasks', path: paths.myTasks, Icon: CheckSquareIcon, count: 'tasks' },
      { label: 'To review', path: paths.toReview, Icon: SealCheckIcon, count: 'reviews' },
      { label: 'Checklist', path: paths.checklist, Icon: ListChecksIcon, nested: true },
      { label: 'Data inbox', path: paths.dataInbox, Icon: TrayIcon },
      { label: 'Final review & lock', path: paths.finalReview, Icon: LockIcon },
    ],
  },
  {
    label: 'Reports',
    items: [
      { label: 'Balance sheet', path: paths.balanceSheet, Icon: ScalesIcon },
      { label: 'Profit and loss', path: paths.profitLoss, Icon: ChartBarIcon },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Runs', path: paths.runs, Icon: ClockCounterClockwiseIcon },
      { label: 'Audit logs', path: paths.auditLogs, Icon: ScrollIcon },
      { label: 'External sharing', path: paths.shared, Icon: ShareNetworkIcon },
      { label: 'Settings', path: paths.settings, Icon: GearIcon },
    ],
  },
];

/** What an external user's rail shows: only what was shared with them. */
export const EXTERNAL_GROUPS: readonly NavGroup[] = [{ label: 'Shared', items: [{ label: 'Shared with you', path: paths.shared, Icon: ShareNetworkIcon }] }];

/** The rail for one person: only the rows their role may open (A-02). */
export function groupsFor(groups: readonly NavGroup[], canSee: (path: string) => boolean): NavGroup[] {
  return groups.map((g) => ({ label: g.label, items: g.items.filter((i) => canSee(i.path)) })).filter((g) => g.items.length > 0);
}
