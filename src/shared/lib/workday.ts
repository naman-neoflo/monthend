/**
 * Working-day arithmetic on plain ISO dates (`2026-12-31`), with no time
 * zone, so every screen works out the same date. Weekends and the given
 * holidays are skipped, like Excel's WORKDAY.
 */

const DAY_MS = 86_400_000;

function toUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

function fromUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function addDays(iso: string, days: number): string {
  return fromUtc(toUtc(iso) + days * DAY_MS);
}

export function dayOfWeek(iso: string): number {
  return new Date(toUtc(iso)).getUTCDay();
}

export function isWeekend(iso: string): boolean {
  const d = dayOfWeek(iso);
  return d === 0 || d === 6;
}

export function isWorkingDay(iso: string, holidays: ReadonlySet<string>): boolean {
  return !isWeekend(iso) && !holidays.has(iso);
}

/**
 * WORKDAY(start, days, holidays): `days` working days after (or before, when
 * negative) `start`. Zero returns `start` unchanged.
 */
export function workday(start: string, days: number, holidays: ReadonlySet<string>): string {
  if (days === 0) return start;
  const step = days > 0 ? 1 : -1;
  let left = Math.abs(days);
  let cur = start;
  while (left > 0) {
    cur = addDays(cur, step);
    if (isWorkingDay(cur, holidays)) left -= 1;
  }
  return cur;
}

/**
 * Working days from `start` to `end`, counting `end` but not `start`;
 * negative when `end` is earlier. Zero when they are the same day.
 */
export function workingDaysBetween(start: string, end: string, holidays: ReadonlySet<string>): number {
  if (start === end) return 0;
  const step = end > start ? 1 : -1;
  let n = 0;
  let cur = start;
  while (cur !== end) {
    cur = addDays(cur, step);
    if (isWorkingDay(cur, holidays)) n += step;
  }
  return n;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parts(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y ?? 1970, m: m ?? 1, d: d ?? 1 };
}

/** `Mon, Jan 4, 2027` */
export function formatLong(iso: string): string {
  const { y, m, d } = parts(iso);
  return `${DAYS[dayOfWeek(iso)]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

/** `Jan 4` */
export function formatShort(iso: string): string {
  const { m, d } = parts(iso);
  return `${MONTHS[m - 1]} ${d}`;
}

/** `Mon, Jan 4` */
export function formatDayShort(iso: string): string {
  const { m, d } = parts(iso);
  return `${DAYS[dayOfWeek(iso)]}, ${MONTHS[m - 1]} ${d}`;
}

/** `December 2026` */
export function formatMonthYear(iso: string): string {
  const { y, m } = parts(iso);
  return `${MONTHS_LONG[m - 1]} ${y}`;
}

export function monthShort(iso: string): string {
  const { y, m } = parts(iso);
  return `${MONTHS[m - 1]}-${String(y).slice(2)}`;
}

/** The last day of the month after the one `iso` falls in. */
export function nextMonthEnd(iso: string): string {
  const { y, m } = parts(iso);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const firstAfter = Date.UTC(nm === 12 ? ny + 1 : ny, nm === 12 ? 0 : nm, 1);
  return fromUtc(firstAfter - DAY_MS);
}

/** Every date of the month `iso` falls in, as ISO strings. */
export function monthDays(iso: string): string[] {
  const { y, m } = parts(iso);
  const out: string[] = [];
  let cur = fromUtc(Date.UTC(y, m - 1, 1));
  while (parts(cur).m === m) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export function dayLabel(closeDay: number): string {
  if (closeDay === 0) return 'ME';
  return closeDay < 0 ? `D${closeDay}` : `D+${closeDay}`;
}
