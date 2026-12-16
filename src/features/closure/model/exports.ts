import type { Cell, Sheet } from '@/shared/lib/xlsx';
import { dayLabel, formatLong, formatMonthYear } from '@/shared/lib/workday';

import { asOfDate, closeDay1, targetClose } from './calendar';
import { shortName } from './people';
import { REC_STATUS_LABEL, STEP_STATUS_LABEL, TASK_STATUS_LABEL, difference, isOverdue, recStatus, tally, taskViews } from './status';
import type { ClosureState, Period } from './types';

function d(iso: string | undefined): string {
  return iso ? formatLong(iso) : '';
}

/** The same four tabs as the workbook: Instructions, Dashboard, Close Checklist, BS Recon Tracker. */
export function workbookSheets(state: ClosureState, period: Period, today: string): Sheet[] {
  const asOf = asOfDate(period, today);
  const views = taskViews(period, state.holidays, asOf);
  const name = (id: string | undefined) => (id ? shortName(state.users, id) : '');
  const threshold = state.company.materialityThreshold;

  const instructions: Sheet = {
    name: 'Instructions',
    header: false,
    widths: [28, 90],
    rows: [
      ['Month End Close Checklist · US GAAP'],
      ['Company', state.company.name],
      ['Month-end date', formatLong(period.monthEnd)],
      ['Status as-of date', formatLong(asOf)],
      ['Close Day 1', formatLong(closeDay1(period, state.holidays))],
      ['Target close complete', formatLong(targetClose(period, state.holidays))],
      ['Materiality threshold', threshold],
      ['Holidays', state.holidays.map((h) => `${h.date} ${h.name}`).join('; ')],
      [],
      ['Close days', 'Working days from month-end: D-3 is three working days before, D+2 the second working day after. Due date = WORKDAY(month-end, close day, holidays).'],
      ['Step status', 'Not Started, In Progress, Complete or N/A (N/A needs a reason). Task status rolls up from its steps.'],
      ['Overdue', 'A step not Complete or N/A whose due date is before the as-of date.'],
      ['% complete', '(Complete + N/A) ÷ total steps.'],
      ['Reconciliation', `Difference = GL − Support. Reconciled when |Difference| ≤ ${threshold.toFixed(2)} and preparer and reviewer have signed. Credits in brackets.`],
      ['Exported', `${formatLong(today)} from Month End Closure`],
    ],
  };

  const phaseRows: Cell[][] = state.phases.map((ph) => {
    const t = tally(views.filter((v) => v.task.phase === ph.number));
    return [`${ph.number}. ${ph.name}`, ph.timing, t.steps, t.complete, t.inProgress, t.na, t.notStarted, Math.round(t.pct * 100) / 100, t.overdue, d(t.due)];
  });
  const all = tally(views);
  const dashboard: Sheet = {
    name: 'Dashboard',
    widths: [36, 14, 8, 8, 12, 8, 12, 12, 10, 22],
    rows: [
      ['Phase', 'Timing', 'Steps', 'Done', 'In progress', 'N/A', 'Not started', '% complete', 'Overdue', 'Phase due'],
      ...phaseRows,
      ['Total', '', all.steps, all.complete, all.inProgress, all.na, all.notStarted, Math.round(all.pct * 100) / 100, all.overdue, d(all.due)],
      [],
      ['Tasks complete', '', all.tasksComplete, 'of', all.tasks],
      ['Tasks in progress', '', all.tasksInProgress],
      ['Tasks not started', '', all.tasksNotStarted],
    ],
  };

  const checklist: Cell[][] = [
    ['Ref', 'Phase', 'Area', 'Task / Step', 'US GAAP / Reference', 'Owner', 'Backup', 'Close Day', 'Due Date', 'Status', 'Overdue', 'Preparer', 'Date Prepared', 'Reviewer', 'Date Reviewed', 'Evidence / Workpaper Ref', 'Comments'],
  ];
  for (const v of views) {
    const t = v.task;
    checklist.push([t.ref, t.phase, t.area, t.name, t.gaap, `${t.owner} (${name(t.ownerId)})`, name(t.backupId), dayLabel(t.closeDay), d(v.due), TASK_STATUS_LABEL[v.status], v.overdue ? 'Yes' : '', name(t.preparerSignedBy), d(t.preparerSignedAt), name(t.reviewerSignedBy), d(t.reviewerSignedAt), t.evidenceRef, t.comments]);
    for (const s of v.steps) {
      checklist.push([s.ref, t.phase, t.area, s.text, '', '', '', dayLabel(t.closeDay), d(v.due), s.status === 'na' ? `N/A: ${s.naReason ?? ''}` : STEP_STATUS_LABEL[s.status], isOverdue(s, v.due, asOf) ? 'Yes' : '', name(s.preparerId), d(s.datePrepared), name(s.reviewerId), d(s.dateReviewed), s.evidenceRef, s.comments]);
    }
  }

  const recs: Cell[][] = [
    ['Account #', 'Account Name', 'Category', 'Support Source', 'GL Balance', 'Support Balance', 'Difference', 'Status', 'Preparer', 'Date Prepared', 'Reviewer', 'Date Reviewed', 'Open Items / Comments'],
  ];
  for (const a of state.accounts) {
    const r = period.recs.find((x) => x.accountNumber === a.number);
    if (!r) continue;
    recs.push([a.number, a.name, a.category, a.source, r.glBalance, r.supportBalance, difference(r), REC_STATUS_LABEL[recStatus(r, threshold)], name(r.preparerId ?? r.ownerId), d(r.datePrepared), name(r.reviewerId), d(r.dateReviewed), r.openItems]);
  }

  return [
    instructions,
    dashboard,
    { name: 'Close Checklist', rows: checklist, widths: [8, 6, 18, 60, 22, 30, 12, 9, 20, 14, 8, 12, 20, 12, 20, 30, 40] },
    { name: 'BS Recon Tracker', rows: recs, widths: [10, 34, 12, 36, 16, 16, 14, 16, 12, 20, 12, 20, 50] },
  ];
}

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}

export function auditCsv(state: ClosureState, events: ClosureState['audit']): string {
  const header = ['Timestamp', 'Period', 'User', 'Action', 'Item type', 'Item', 'Old value', 'New value'];
  const periodName = (id: string) => {
    const p = state.periods.find((x) => x.id === id) ?? state.archived.find((x) => x.id === id);
    return p ? formatMonthYear(p.monthEnd) : id;
  };
  const rows = events.map((e) => [e.at.replace('T', ' '), periodName(e.periodId), e.userId === 'system' ? 'System' : shortName(state.users, e.userId), e.action, e.itemType, e.item, e.oldValue, e.newValue]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

export function fileStem(period: Pick<Period, 'monthEnd'>): string {
  const [y, m] = period.monthEnd.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m) - 1] ?? m}-${(y ?? '').slice(2)}`;
}

