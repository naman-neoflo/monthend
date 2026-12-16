import { Box, Button, Link, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from '@neofloai/atoms';
import { useState } from 'react';

import { formatShort } from '@/shared/lib/workday';

import { reviewStep, setStepStatus } from '../model/actions';
import { canReview, canWork, shortName } from '../model/people';
import { waitingMessage } from '../model/handoff';
import { STEP_STATUS_LABEL, isDone, isOverdue } from '../model/status';
import type { TaskView } from '../model/status';
import type { StepStatus } from '../model/types';
import { useClosure } from '../state/useClosure';
import { FilePicker } from './FilePicker';
import { NaReasonDialog } from './NaReasonDialog';
import { StepStatusTag } from './StepStatusTag';
import { TONE_SX } from './tones';
import { useEvidence } from './useEvidence';
import { useRun } from './useRun';

const STATUSES: StepStatus[] = ['not_started', 'in_progress', 'complete', 'na'];

/**
 * A task's steps: status, preparer, reviewer and evidence. The task's
 * owner, backup and the Controller change status here; a reviewer signs
 * a step someone else prepared.
 */
export function StepsTable({ view }: { view: TaskView }) {
  const { state, period, user, asOf, locked } = useClosure();
  const run = useRun();
  const { upload, open } = useEvidence();
  const [naFor, setNaFor] = useState<string | null>(null);
  const editable = !locked && canWork(user, view.task);
  const reviewer = !locked && canReview(user);
  // A Waiting task cannot start until its inputs are done; N/A is still allowed.
  const waiting = view.handoff.state === 'waiting';

  const change = (ref: string, status: StepStatus) => {
    if (status === 'na') setNaFor(ref);
    else run(`${ref} set to ${STEP_STATUS_LABEL[status]}.`, setStepStatus, ref, status);
  };

  return (
    <>
      <TableContainer>
        <Table size="sm">
          <TableHead>
            <TableRow>
              <TableCell>Step</TableCell>
              <TableCell sx={{ width: '34%' }}>Process step</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Prepared</TableCell>
              <TableCell>Reviewed</TableCell>
              <TableCell sx={{ minWidth: 200 }}>Evidence / workpaper</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {view.steps.map((s) => {
              const late = isOverdue(s, view.due, asOf);
              const files = period.evidence.filter((e) => e.linkedType === 'step' && e.linkedId === s.ref);
              const ownPrep = s.preparerId === user?.id;
              return (
                <TableRow key={s.ref}>
                  <TableCell>{s.ref}</TableCell>
                  <TableCell sx={{ whiteSpace: 'normal' }} secondary={s.status === 'na' ? `N/A: ${s.naReason ?? ''}` : undefined}>{s.text}</TableCell>
                  <TableCell>
                    {editable ? (
                      <Stack sx={{ gap: 0.5 }}>
                        <Select value={s.status} onChange={(e) => {
                            const next = STATUSES.find((x) => x === e.target.value);
                            if (next) change(s.ref, next);
                          }} sx={{ minWidth: 150 }} aria-label={`Status of ${s.ref}`} {...(late ? { status: 'warning' as const } : {})}>
                          {STATUSES.map((st) => (
                            <MenuItem key={st} value={st} disabled={waiting && (st === 'in_progress' || st === 'complete')}>
                              {STEP_STATUS_LABEL[st]}
                            </MenuItem>
                          ))}
                        </Select>
                        {late && (
                          <Typography variant="caption" sx={TONE_SX.warning}>
                            Overdue
                          </Typography>
                        )}
                        {waiting && s.status === 'not_started' && (
                          <Typography variant="caption" color="text.secondary">
                            {waitingMessage(view.handoff.open)}
                          </Typography>
                        )}
                      </Stack>
                    ) : (
                      <StepStatusTag status={s.status} overdue={late} />
                    )}
                  </TableCell>
                  <TableCell>
                    {s.preparerId ? (isDone(s.status) ? `${shortName(state.users, s.preparerId)} · ${formatShort(s.datePrepared ?? '')}` : `${shortName(state.users, s.preparerId)} · started ${formatShort(s.startedAt ?? '')}`) : '—'}
                  </TableCell>
                  <TableCell>
                    {s.reviewerId ? (
                      `${shortName(state.users, s.reviewerId)} · ${formatShort(s.dateReviewed ?? '')}`
                    ) : isDone(s.status) && s.status !== 'na' ? (
                      <Stack sx={{ gap: 0.5, alignItems: 'flex-start' }}>
                        <Typography variant="body2" sx={TONE_SX.warning}>
                          Awaiting review
                        </Typography>
                        {reviewer && (
                          <Tooltip title={ownPrep ? 'You prepared this step: another reviewer must sign.' : ''}>
                            <Box component="span">
                              <Button size="sm" appearance="outline" disabled={ownPrep} onClick={() => run(`${s.ref} reviewed.`, reviewStep, s.ref)}>
                                Sign as reviewer
                              </Button>
                            </Box>
                          </Tooltip>
                        )}
                      </Stack>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>
                    <Stack sx={{ gap: 0.5, alignItems: 'flex-start' }}>
                      {files.map((f) => (
                        <Link key={f.id} component="button" type="button" variant="body2" onClick={() => open(f)}>
                          {f.fileName}
                        </Link>
                      ))}
                      {s.evidenceRef && !files.some((f) => f.fileName === s.evidenceRef) && <Typography variant="body2">{s.evidenceRef}</Typography>}
                      {editable && <FilePicker label={files.length || s.evidenceRef ? 'Add file' : 'Attach file'} onFiles={(fs) => upload('step', s.ref, fs)} />}
                      {!editable && files.length === 0 && !s.evidenceRef && '—'}
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <NaReasonDialog
        stepRef={naFor}
        onClose={() => setNaFor(null)}
        onConfirm={(reason) => {
          if (naFor) run(`${naFor} marked N/A.`, setStepStatus, naFor, 'na', reason);
          setNaFor(null);
        }}
      />
    </>
  );
}
