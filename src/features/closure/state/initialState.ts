import { applyProgress } from '../model/seed';
import { buildPeriod } from '../model/period';
import type { ClosureState, Ctx } from '../model/types';
import { acknowledgeCalendar, publishCalendar, runReminders } from '../model/workflow';
import { ARCHIVED, COMPANY, HOLIDAYS, ROLES, USERS } from '../mocks/company.mock';
import { AUDIT, DEC_ACKS, DEC_COMMENTS, DEC_EVIDENCE, DEC_RECS, DEC_STEPS, DEC_TASKS } from '../mocks/december.mock';
import { DEPENDENCIES } from '../mocks/dependencies.mock';
import { ACCOUNTS, PHASES, STEP_TEMPLATES, TASK_TEMPLATES } from '../mocks/template.mock';

function at(by: string, stamp: string): Ctx {
  return { by, at: stamp, today: stamp.slice(0, 10) };
}

/**
 * The demo as the screens show it: Your Company Inc., the December 2026
 * close as of Mon, Jan 5, 2027 (D+2), acting as the Controller.
 *
 * The history is replayed through the same rules the app uses: A. Patel
 * published the calendar on Dec 22, most owners pressed "Got it", work
 * reached the Jan 5 snapshot, and the 9:00 reminders ran on Jan 4.
 */
export function initialState(): ClosureState {
  const draft = buildPeriod({
    monthEnd: '2026-12-31',
    ownerId: 'u-apatel',
    taskTemplates: TASK_TEMPLATES,
    stepTemplates: STEP_TEMPLATES,
    accounts: ACCOUNTS,
    roles: ROLES,
    users: USERS,
    dependencies: DEPENDENCIES,
  });
  let s: ClosureState = {
    company: COMPANY,
    users: USERS,
    currentUserId: 'u-apatel',
    roles: ROLES,
    holidays: HOLIDAYS,
    phases: PHASES,
    taskTemplates: TASK_TEMPLATES,
    stepTemplates: STEP_TEMPLATES,
    accounts: ACCOUNTS,
    dependencies: DEPENDENCIES,
    periods: [{ ...draft, asOf: '2027-01-05' }],
    archived: ARCHIVED,
    activePeriodId: draft.id,
    audit: [],
    notifications: [],
    emails: [],
    preferences: [],
    outOfOffice: [],
  };
  s = publishCalendar(s, at('u-apatel', '2026-12-22T09:00:00')).state;
  for (const ack of DEC_ACKS) s = acknowledgeCalendar(s, at(ack.userId, ack.at)).state;
  const [period] = s.periods;
  if (period) s = { ...s, periods: [{ ...applyProgress(period, DEC_STEPS, DEC_TASKS, DEC_RECS), evidence: DEC_EVIDENCE, comments: DEC_COMMENTS }] };
  s = runReminders(s, at('u-apatel', '2027-01-04T09:00:00'), '2027-01-04').state;
  return { ...s, audit: [...s.audit, ...AUDIT].toSorted((a, b) => a.at.localeCompare(b.at)) };
}
