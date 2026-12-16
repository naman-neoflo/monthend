import { recStatus, rollUp, stepsOf, isDone } from './status';
import type { ClosureState, Period } from './types';

export interface Readiness {
  ready: boolean;
  stepsDone: number;
  stepsTotal: number;
  accountsDone: number;
  accountsTotal: number;
  /** Task 6.6, Controller & CFO sign-off. */
  signoffDone: boolean;
  cfoSigned: boolean;
  blockers: string[];
}

/**
 * A period can be locked only when every step is Complete or N/A, every
 * account is reconciled and reviewed, and task 6.6 is complete.
 */
export function lockReadiness(state: ClosureState, period: Period): Readiness {
  const stepsDone = period.steps.filter((s) => isDone(s.status)).length;
  const accountsDone = period.recs.filter((r) => recStatus(r, state.company.materialityThreshold) === 'reconciled').length;
  const signoff = stepsOf(period, '6.6');
  const signoffDone = signoff.length > 0 && rollUp(signoff) === 'complete';
  const cfoStep = signoff.find((s) => s.ref === '6.6.2');
  const cfoSigned = cfoStep ? isDone(cfoStep.status) : signoffDone;
  const blockers: string[] = [];
  if (stepsDone < period.steps.length) blockers.push(`${period.steps.length - stepsDone} steps not Complete or N/A`);
  if (accountsDone < period.recs.length) blockers.push(`${period.recs.length - accountsDone} accounts not reconciled and reviewed`);
  if (!signoffDone) blockers.push(cfoSigned ? 'task 6.6 sign-off not complete' : 'CFO has not signed task 6.6');
  return {
    ready: blockers.length === 0,
    stepsDone,
    stepsTotal: period.steps.length,
    accountsDone,
    accountsTotal: period.recs.length,
    signoffDone,
    cfoSigned,
    blockers,
  };
}
