import { applyProgress } from '../model/seed';
import { buildPeriod } from '../model/period';
import type { ClosureState } from '../model/types';
import { ARCHIVED, COMPANY, HOLIDAYS, ROLES, USERS } from '../mocks/company.mock';
import { AUDIT, DEC_COMMENTS, DEC_EVIDENCE, DEC_RECS, DEC_STEPS, DEC_TASKS, NOTIFICATIONS } from '../mocks/december.mock';
import { ACCOUNTS, PHASES, STEP_TEMPLATES, TASK_TEMPLATES } from '../mocks/template.mock';

/**
 * The demo as the screens show it: Your Company Inc., the December 2026
 * close as of Mon, Jan 5, 2027 (D+2), nobody signed in yet.
 */
export function initialState(): ClosureState {
  const december = buildPeriod({
    monthEnd: '2026-12-31',
    ownerId: 'u-apatel',
    taskTemplates: TASK_TEMPLATES,
    stepTemplates: STEP_TEMPLATES,
    accounts: ACCOUNTS,
    roles: ROLES,
    users: USERS,
  });
  const seeded = applyProgress({ ...december, asOf: '2027-01-05' }, DEC_STEPS, DEC_TASKS, DEC_RECS);
  return {
    company: COMPANY,
    users: USERS,
    currentUserId: 'u-apatel',
    roles: ROLES,
    holidays: HOLIDAYS,
    phases: PHASES,
    taskTemplates: TASK_TEMPLATES,
    stepTemplates: STEP_TEMPLATES,
    accounts: ACCOUNTS,
    periods: [{ ...seeded, evidence: DEC_EVIDENCE, comments: DEC_COMMENTS }],
    archived: ARCHIVED,
    activePeriodId: seeded.id,
    audit: AUDIT,
    notifications: NOTIFICATIONS,
  };
}
