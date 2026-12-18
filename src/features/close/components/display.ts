import type { TagVariant } from '@neofloai/atoms';

import type { InboxStatus, JobRun, PointStatus, ReviewStatus } from '../model/types';

/** "$12,450"; negatives as "−$12,450". */
export function money(n: number): string {
  const s = `$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
  return n < 0 ? `−${s}` : s;
}

/** Statement figure in $ thousands: "9,097", negatives in brackets "(145)". */
export function thousands(n: number): string {
  const k = Math.round(n / 1000);
  if (k === 0) return '—';
  const s = Math.abs(k).toLocaleString('en-US');
  return k < 0 ? `(${s})` : s;
}

export function eps(n: number): string {
  const s = Math.abs(n).toFixed(2);
  return n < 0 ? `(${s})` : s;
}

export const POINT_TAG: Record<PointStatus, TagVariant> = {
  'Not started': 'secondary',
  'In process': 'information',
  Completed: 'success',
  'Not applicable': 'secondary',
};

export const REVIEW_TAG: Record<ReviewStatus, TagVariant> = {
  Open: 'secondary',
  'Submitted for review': 'warning',
  Approved: 'success',
  'Sent back': 'error',
  Locked: 'primary',
  Reopened: 'orange',
};

export const INBOX_TAG: Record<InboxStatus, TagVariant> = {
  Processed: 'success',
  'Needs attention': 'warning',
  Scheduled: 'secondary',
  Failed: 'error',
};

export const RUN_TAG: Record<JobRun['result'], TagVariant> = {
  Succeeded: 'success',
  Held: 'warning',
  Failed: 'error',
  Scheduled: 'secondary',
};

export const POINT_STATUSES: PointStatus[] = ['Not started', 'In process', 'Completed', 'Not applicable'];

/** "Good morning" by the clock's hour. */
export function greeting(now: string): string {
  const h = Number(now.slice(11, 13));
  return h < 12 ? 'Good morning' : h < 17 ? 'Afternoon' : 'Good evening';
}

export function durationText(ms: number): string {
  if (ms <= 0) return '—';
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s`;
  return `${Math.round(ms / 60_000)}m`;
}

/** Props that make a whole card act as a button: click, Enter or Space. */
export function clickable(onClick: (() => void) | undefined, label: string) {
  if (!onClick) return {};
  return {
    onClick,
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    },
  };
}

/** The pointer and hover lift for a card made clickable with `clickable`. */
export function clickSx(onClick: (() => void) | undefined) {
  return onClick ? { cursor: 'pointer', transition: 'box-shadow 120ms, transform 120ms', '&:hover': { boxShadow: 3, transform: 'translateY(-1px)' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } } : {};
}
