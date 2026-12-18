import { addDays, isWorkingDay, workday, workingDaysBetween } from '@/shared/lib/workday';

import type { Holiday } from './types';

export { addDays };

/** Every holiday date that applies to the close (company-wide or for a company in it). */
export function holidaySet(holidays: readonly Holiday[]): Set<string> {
  return new Set(holidays.map((h) => h.date));
}

/** BD0: the last business day of the month that ends on `monthEnd`. */
export function bd0(monthEnd: string, holidays: ReadonlySet<string>): string {
  let d = monthEnd;
  while (!isWorkingDay(d, holidays)) d = addDays(d, -1);
  return d;
}

/** The date of BD+n (n may be negative: BD-3). */
export function bdDate(monthEnd: string, n: number, holidays: ReadonlySet<string>): string {
  return workday(bd0(monthEnd, holidays), n, holidays);
}

/**
 * Which business day a date is, counted from BD0. A weekend or holiday
 * counts as the business day before it, so Saturday after BD+4 is BD+4.
 */
export function bdOf(monthEnd: string, date: string, holidays: ReadonlySet<string>): number {
  let d = date;
  while (!isWorkingDay(d, holidays)) d = addDays(d, -1);
  return workingDaysBetween(bd0(monthEnd, holidays), d, holidays);
}

/** "BD+3", "BD0", "BD-3". */
export function bdLabel(n: number): string {
  if (n === 0) return 'BD0';
  if (n > 5) return 'After BD+5';
  return n > 0 ? `BD+${n}` : `BD${n}`;
}

/** Business days between two dates, as BD numbers (b − a). */
export function bdBetween(monthEnd: string, a: string, b: string, holidays: ReadonlySet<string>): number {
  return bdOf(monthEnd, b, holidays) - bdOf(monthEnd, a, holidays);
}

/** The local date part of a clock value ("2026-12-03T10:45"). */
export function dateOf(at: string): string {
  return at.slice(0, 10);
}

/** "10:45 AM" from "2026-12-03T10:45". */
export function timeOf(at: string): string {
  const hh = Number(at.slice(11, 13));
  const mm = at.slice(14, 16);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${hh < 12 ? 'AM' : 'PM'}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Dec 3, 10:45 AM". */
export function stamp(at: string): string {
  const m = Number(at.slice(5, 7));
  const d = Number(at.slice(8, 10));
  return `${MONTHS[m - 1] ?? ''} ${d}, ${timeOf(at)}`;
}

/** "Wed, Dec 3". */
export function dayShort(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return `${DAYS[wd] ?? ''}, ${MONTHS[(m ?? 1) - 1] ?? ''} ${d ?? ''}`;
}

/** "Dec 3". */
export function monthDay(date: string): string {
  const m = Number(date.slice(5, 7));
  return `${MONTHS[m - 1] ?? ''} ${Number(date.slice(8, 10))}`;
}

/** Minutes between two clock values. */
function clockMs(s: string): number {
  return Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)), Number(s.slice(11, 13)), Number(s.slice(14, 16)));
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function minutesBetween(a: string, b: string): number {
  return Math.round((clockMs(b) - clockMs(a)) / 60_000);
}

/** A clock value `minutes` later. */
export function addMinutes(at: string, minutes: number): string {
  const d = new Date(clockMs(at) + minutes * 60_000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

