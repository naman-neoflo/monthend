import { formatLong, formatMonthYear } from '@/shared/lib/workday';

import { nextId } from './ids';
import { userById } from './people';
import type { ClosureState, Ctx, Email, NoticeCode, Notification, NotificationPreference, Period } from './types';

/** Appendix B of add-on 1. */
export const NOTICE_LABEL: Record<NoticeCode, string> = {
  N1: 'Calendar published',
  N2: 'Dates changed',
  N3: 'Task assigned',
  N4: 'Calendar not confirmed',
  N5: 'Inputs ready',
  N6: 'Due tomorrow',
  N7: 'Due today',
  N8: 'Upstream task late',
  N9: 'Overdue',
  N10: 'Escalation',
  N11: 'Submitted for review',
  N12: 'Returned by reviewer',
  N13: 'Input changed after start',
  N14: '@mention',
  N15: 'Ready to lock / locked',
};

export const NOTICE_CODES = Object.keys(NOTICE_LABEL).filter((k): k is NoticeCode => k in NOTICE_LABEL);

/** Emailed whatever the person's preferences say. */
export const ALWAYS_EMAILED: ReadonlySet<NoticeCode> = new Set(['N1', 'N9', 'N10']);

/** Reminders: in the app at once, by email only in the 9:00 digest. */
export const DIGEST_CODES: ReadonlySet<NoticeCode> = new Set(['N4', 'N6', 'N7', 'N8', 'N9', 'N10']);

export const DEFAULT_TIME_ZONE = 'America/New_York';
export const DEFAULT_DIGEST_TIME = '09:00';

export function preferenceOf(state: Pick<ClosureState, 'preferences'>, userId: string): NotificationPreference {
  return state.preferences.find((p) => p.userId === userId) ?? { userId, emailOff: [], digestTime: DEFAULT_DIGEST_TIME, timeZone: DEFAULT_TIME_ZONE };
}

export function wantsEmail(state: Pick<ClosureState, 'preferences'>, userId: string, code: NoticeCode): boolean {
  return ALWAYS_EMAILED.has(code) || !preferenceOf(state, userId).emailOff.includes(code);
}

export interface NoticeInput {
  code: NoticeCode;
  to: readonly string[];
  title: string;
  text: string;
  link: string;
  taskRef?: string | undefined;
  /** Part of the dedupe key; defaults to the day, so a reminder goes once a day. */
  key?: string | undefined;
  /** Send to the person making the change too (reminders and the publish notice). */
  includeSelf?: boolean | undefined;
  /** Lines for the email; the text when absent. */
  emailLines?: string[] | undefined;
  attachment?: Email['attachment'];
  period?: Period | undefined;
}

export interface Sent {
  state: ClosureState;
  notices: Notification[];
}

function periodOf(state: ClosureState, input: NoticeInput): Period | undefined {
  return input.period ?? state.periods.find((p) => p.id === state.activePeriodId);
}

/**
 * Stores one notice per person, never twice for the same key, and emails
 * it at once unless it is a reminder (those go in the morning digest).
 * Nothing is sent for a Draft period.
 */
export function sendNotices(state: ClosureState, ctx: Ctx, input: NoticeInput): Sent {
  const period = periodOf(state, input);
  if (!period || period.status === 'draft') return { state, notices: [] };
  const seen = new Set(state.notifications.map((n) => n.dedupeKey));
  const notices: Notification[] = [];
  const emails: Email[] = [];
  for (const userId of new Set(input.to)) {
    const user = userById(state.users, userId);
    if (!user?.active || (!input.includeSelf && userId === ctx.by)) continue;
    const dedupeKey = `${input.code}:${input.taskRef ?? period.id}:${userId}:${input.key ?? ctx.today}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const emailed = wantsEmail(state, userId, input.code);
    notices.push({ id: nextId('n', ctx), userId, code: input.code, periodId: period.id, taskRef: input.taskRef, at: ctx.at, title: input.title, text: input.text, link: input.link, dedupeKey, emailed, read: false });
    if (emailed && !DIGEST_CODES.has(input.code)) {
      emails.push({ id: nextId('e', ctx), userId, to: user.email, at: ctx.at, kind: input.code, subject: input.title, lines: input.emailLines ?? [input.text], dedupeKey, attachment: input.attachment });
    }
  }
  if (notices.length === 0) return { state, notices };
  return { state: { ...state, notifications: [...state.notifications, ...notices], emails: [...state.emails, ...emails] }, notices };
}

/** sendNotices, when only the state matters. */
export function notice(state: ClosureState, ctx: Ctx, input: NoticeInput): ClosureState {
  return sendNotices(state, ctx, input).state;
}

export function markRead(state: ClosureState, userId: string, at: string, ids?: readonly string[]): ClosureState {
  const only = ids ? new Set(ids) : null;
  return {
    ...state,
    notifications: state.notifications.map((n) => (n.userId === userId && !n.read && (!only || only.has(n.id)) ? { ...n, read: true, readAt: at } : n)),
  };
}

function icsDate(iso: string): string {
  return iso.replaceAll('-', '');
}

function icsEscape(text: string): string {
  return text.replaceAll('\\', '\\\\').replaceAll(';', String.raw`\;`).replaceAll(',', '\\,').replaceAll('\n', '\\n');
}

/** A calendar file with one all-day event per due date, listing what is due that day. */
export function calendarFile(company: string, period: Pick<Period, 'id' | 'monthEnd'>, userId: string, tasks: readonly { ref: string; name: string; due: string }[], stamp: string): string {
  const byDate = new Map<string, string[]>();
  for (const t of tasks) byDate.set(t.due, [...(byDate.get(t.due) ?? []), `${t.ref} ${t.name}`]);
  const events = [...byDate.entries()]
    .toSorted((a, b) => a[0].localeCompare(b[0]))
    .flatMap(([date, names]) => {
      const next = new Date(`${date}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const end = next.toISOString().slice(0, 10);
      return [
        'BEGIN:VEVENT',
        `UID:${period.id}-${userId}-${date}@month-end-closure`,
        `DTSTAMP:${stamp.replaceAll(/[-:]/g, '')}`,
        `DTSTART;VALUE=DATE:${icsDate(date)}`,
        `DTEND;VALUE=DATE:${icsDate(end)}`,
        `SUMMARY:${icsEscape(`Close due: ${names.length === 1 ? names[0] ?? '' : `${names.length} tasks`}`)}`,
        `DESCRIPTION:${icsEscape(`${formatMonthYear(period.monthEnd)} close\n${names.join('\n')}`)}`,
        'END:VEVENT',
      ];
    });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${icsEscape(company)}//Month End Closure//EN`, 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}

export function dueLine(t: { ref: string; name: string; due: string }): string {
  return `${t.ref} ${t.name} · due ${formatLong(t.due)}`;
}
