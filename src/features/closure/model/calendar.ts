import { workday, workingDaysBetween } from '@/shared/lib/workday';

import type { Holiday, Period, Task } from './types';

export function holidaySet(holidays: readonly Holiday[]): ReadonlySet<string> {
  return new Set(holidays.map((h) => h.date));
}

/** Due date = WORKDAY(month-end, close day, holidays). */
export function dueDate(monthEnd: string, closeDay: number, holidays: readonly Holiday[]): string {
  return workday(monthEnd, closeDay, holidaySet(holidays));
}

/** Due date = the manual date when the Controller set one, else WORKDAY(month-end, close day, holidays). */
export function taskDue(period: Pick<Period, 'monthEnd'>, task: Pick<Task, 'closeDay' | 'dueManual'>, holidays: readonly Holiday[]): string {
  return task.dueManual ?? dueDate(period.monthEnd, task.closeDay, holidays);
}

/** Close Day 1 = WORKDAY(month-end, 1). */
export function closeDay1(period: Pick<Period, 'monthEnd'>, holidays: readonly Holiday[]): string {
  return dueDate(period.monthEnd, 1, holidays);
}

/** Target close complete = WORKDAY(month-end, 5). */
export function targetClose(period: Pick<Period, 'monthEnd'>, holidays: readonly Holiday[]): string {
  return dueDate(period.monthEnd, 5, holidays);
}

/** The status as-of date: the one set in setup, or today when blank. */
export function asOfDate(period: Pick<Period, 'asOf'>, today: string): string {
  return period.asOf ?? today;
}

/**
 * The close day the as-of date falls on: D+2 on the second working day
 * after month-end, D-3 three working days before it, 0 on month-end.
 */
export function currentCloseDay(period: Pick<Period, 'monthEnd'>, asOf: string, holidays: readonly Holiday[]): number {
  return workingDaysBetween(period.monthEnd, asOf, holidaySet(holidays));
}

/** Working days from the as-of date to the target, not counting the as-of date. */
export function workingDaysLeft(period: Pick<Period, 'monthEnd'>, asOf: string, holidays: readonly Holiday[]): number {
  return Math.max(0, workingDaysBetween(asOf, targetClose(period, holidays), holidaySet(holidays)));
}

/** The close days the timeline and calendar show, D-5 to D+6. */
export const CLOSE_DAYS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6] as const;

export function isQuarterEnd(monthEnd: string): boolean {
  const m = Number(monthEnd.slice(5, 7));
  return m % 3 === 0;
}

export function isYearEnd(monthEnd: string): boolean {
  return monthEnd.slice(5, 7) === '12';
}

/** `2026-12` for a period's evidence folder. */
export function periodKey(monthEnd: string): string {
  return monthEnd.slice(0, 7);
}
