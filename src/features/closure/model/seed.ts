import type { Period, Reconciliation, StepStatus, Task } from './types';

/** Where one step of a period stands, in the shape a status export carries. */
export interface StepProgress {
  ref: string;
  status: StepStatus;
  /** Preparer (or the person working an In Progress step). */
  by: string;
  /** Date prepared, or the date work started for In Progress. */
  on: string;
  reviewer?: string | undefined;
  reviewedOn?: string | undefined;
  evidenceRef?: string | undefined;
  naReason?: string | undefined;
}

export type TaskPatch = Pick<Task, 'ref'> & Partial<Pick<Task, 'evidenceRef' | 'comments'>>;

export type RecProgress = Pick<Reconciliation, 'accountNumber' | 'glBalance' | 'supportBalance'> &
  Partial<Pick<Reconciliation, 'ownerId' | 'preparerId' | 'datePrepared' | 'reviewerId' | 'dateReviewed' | 'openItems'>>;

/** Lays a status snapshot over a freshly built period. */
export function applyProgress(
  period: Period,
  steps: readonly StepProgress[],
  tasks: readonly TaskPatch[],
  recs: readonly RecProgress[],
): Period {
  const byStep = new Map(steps.map((p) => [p.ref, p]));
  const byTask = new Map(tasks.map((p) => [p.ref, p]));
  const byRec = new Map(recs.map((p) => [p.accountNumber, p]));
  return {
    ...period,
    tasks: period.tasks.map((t) => ({ ...t, ...byTask.get(t.ref) })),
    steps: period.steps.map((s) => {
      const p = byStep.get(s.ref);
      if (!p) return s;
      const done = p.status === 'complete' || p.status === 'na';
      return {
        ...s,
        status: p.status,
        preparerId: p.by,
        startedAt: p.status === 'in_progress' ? p.on : undefined,
        datePrepared: done ? p.on : undefined,
        reviewerId: p.reviewer,
        dateReviewed: p.reviewedOn,
        evidenceRef: p.evidenceRef ?? s.evidenceRef,
        naReason: p.naReason,
      };
    }),
    recs: period.recs.map((r) => {
      const p = byRec.get(r.accountNumber);
      return p ? { ...r, ...p } : r;
    }),
  };
}
