import { stamp } from './calendar';
import type { AuditEntry, CloseState, Email, JobRun, Notice, NoticeEvent } from './types';

/** FNV-1a over a string, run twice with different seeds for a 64-bit hex digest. */
export function digest(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

function entryText(e: Omit<AuditEntry, 'hash'>, prev: string): string {
  return [prev, e.seq, e.at, e.userId, e.object, e.objectId, e.action, e.oldValue, e.newValue].join('|');
}

/** A new record id. */
export function nextId(state: CloseState, prefix: string): { id: string; state: CloseState } {
  const seq = state.seq + 1;
  return { id: `${prefix}-${seq}`, state: { ...state, seq } };
}

/** Runs numbered in the order they start (A-09), R-1001 first, and listed newest first. */
export function numberRuns(runs: readonly JobRun[]): JobRun[] {
  return runs
    .toSorted((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((r, i) => Object.assign({}, r, { id: `R-${1001 + i}` }))
    .toReversed();
}

/**
 * Appends one row to the audit log. The log is append-only: there is no
 * function that edits or removes a row, and each row's hash covers the
 * previous row's hash, so any change breaks the chain.
 */
export function withAudit(state: CloseState, userId: string, object: string, objectId: string, action: string, oldValue = '', newValue = ''): CloseState {
  const prev = state.audit[state.audit.length - 1];
  const seq = (prev?.seq ?? 0) + 1;
  const base = { id: `AUD-${seq}`, seq, at: state.now, userId, object, objectId, action, oldValue, newValue };
  const entry: AuditEntry = { ...base, hash: digest(entryText(base, prev?.hash ?? 'genesis')) };
  return { ...state, audit: [...state.audit, entry] };
}

/** Re-computes every hash. Returns the first row that does not match, if any. */
export function verifyChain(audit: readonly AuditEntry[]): { ok: true; rows: number } | { ok: false; seq: number } {
  let prev = 'genesis';
  for (const e of audit) {
    const { hash, ...rest } = e;
    if (digest(entryText(rest, prev)) !== hash) return { ok: false, seq: e.seq };
    prev = hash;
  }
  return { ok: true, rows: audit.length };
}

/** Events nobody can switch email off for (R16). */
export const MANDATORY_EMAIL: NoticeEvent[] = ['Overdue', 'Escalation'];

/** Events that go out as their own email rather than waiting for the daily summary. */
const IMMEDIATE_EMAIL: ReadonlySet<NoticeEvent> = new Set<NoticeEvent>(['TB loaded', 'Validation failed', 'Checklist ready for approval', 'Task assigned', 'Overdue', 'Escalation', 'Sent back', 'Close locked', 'TB refreshed', 'Shared with you', 'Reopened', 'Change approval']);

/**
 * Sends one in-app notice (and an email where that event emails) to each
 * person. The same dedupe key is never sent twice to the same person.
 */
function withNotice(s: CloseState, seq: number, notice: Notice, emails: Email[]): CloseState {
  return { ...s, seq, notices: [notice, ...s.notices], emails };
}

export function notify(state: CloseState, userIds: readonly string[], event: NoticeEvent, title: string, text: string, link: string, dedupeKey?: string): CloseState {
  let s = state;
  const seen = new Set<string>();
  for (const userId of userIds) {
    if (seen.has(userId)) continue;
    seen.add(userId);
    const key = `${dedupeKey ?? `${event}:${title}:${state.now}`}:${userId}`;
    if (s.notices.some((n) => n.dedupeKey === key)) continue;
    const pref = s.preferences.find((p) => p.userId === userId);
    const emailOn = MANDATORY_EMAIL.includes(event) || (IMMEDIATE_EMAIL.has(event) && !(pref?.emailOff ?? []).includes(event));
    const seq = s.seq + 1;
    const notice: Notice = { id: `N-${seq}`, userId, event, at: s.now, title, text, link, read: false, emailed: emailOn, dedupeKey: key };
    const emails: Email[] = emailOn ? [...s.emails, { id: `E-${seq}`, userId, at: s.now, subject: title, lines: [text, `Open: ${link}`, `Sent ${stamp(s.now)}`], kind: event }] : s.emails;
    s = withNotice(s, seq, notice, emails);
  }
  return s;
}
