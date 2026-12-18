import { Alert, Box, Button, Card, CardActions, CardContent, CardHeader, IconButton, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Tooltip, Typography, useSnackbar } from '@neofloai/atoms';
import { FileIcon, PaperclipIcon, PlusIcon, SparkleIcon, XIcon } from '@neofloai/atoms/icons';
import { useRef, useState } from 'react';

import { formatBytes } from '@/shared/lib/download';
import { sha256Hex } from '@/shared/lib/hash';

import { addEvidence, addManagerPoint, approveNa, approveTask, removeEvidence, secondSignoff, sendBack, setPointStatus, submitTask } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { accountAmount, accountOf, awaitingSecond, backupFor, bdNow, countPoints, managedTeams, nameOf, needsSecondSignoff, secondSigner, teamName, waitingOn } from '../model/close';
import type { CloseTask, PointStatus } from '../model/types';
import { useClose } from '../state/useClose';
import { money, POINT_STATUSES, POINT_TAG, REVIEW_TAG } from './display';
import { ReasonDialog } from './ReasonDialog';

/**
 * One account's checklist: each point with its status and evidence, and
 * the maker/checker actions. Every rule (evidence before Completed, a
 * reason for Not applicable, no self-approval) is enforced in the model,
 * so the message shown here is the model's own.
 */
export function TaskPanel({ task }: { task: CloseTask }) {
  const { state, period, user, run } = useClose();
  const { success, error } = useSnackbar();
  const [na, setNa] = useState<string | null>(null);
  const [back, setBack] = useState(false);
  const [newPoint, setNewPoint] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [evidenceFor, setEvidenceFor] = useState<string | null>(null);
  const bd = bdNow(state, period);
  const acc = accountOf(state, task.account);
  const amount = accountAmount(state, period, acc);
  const c = countPoints(task.points);
  const isMaker = task.makerId === user.id || backupFor(state, user.id).includes(task.makerId);
  const isChecker = task.checkerId === user.id;
  const second = needsSecondSignoff(task) ? secondSigner(state, task) : undefined;
  const isManager = managedTeams(state, user.id).includes(task.team) || user.role === 'Controller';
  const locked = period.status === 'Locked' || task.review === 'Locked';
  const editable = isMaker && !locked && (task.review === 'Open' || task.review === 'Sent back' || task.review === 'Reopened');
  const blocked = waitingOn(period, task);

  const report = (r: ReturnType<typeof run>, ok: string) => {
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };
  const setStatus = (pointId: string, status: PointStatus) => {
    if (status === 'Not applicable') {
      setNa(pointId);
      return;
    }
    report(
      run((s, u) => setPointStatus(s, u, task.id, pointId, status)),
      `Point marked ${status}.`,
    );
  };

  return (
    <Card component="section">
      <CardHeader
        title={`${task.account} · ${task.title}`}
        subheader={`${teamName(state, task.team)} · ${task.area} · maker ${nameOf(state, task.makerId)} · checker ${nameOf(state, task.checkerId)}${second ? ` · second sign-off ${nameOf(state, second)}` : ''} · due ${bdLabel(task.dueBd)}`}
        action={
          <Stack direction="row" spacing={1}>
            {task.source === 'Suggested' && <Tag size="sm" variant="purple" icon={<SparkleIcon />} label="Suggested" />}
            {task.keyControl && <Tag size="sm" variant="orange" label="Key control" />}
            <Tag size="sm" variant={REVIEW_TAG[task.review]} label={awaitingSecond(task) ? 'Awaiting second sign-off' : task.review} />
          </Stack>
        }
      />
      <CardContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {`${task.description} ${amount !== undefined ? `Balance as per ${acc?.kind === 'PL' ? 'P&L (month)' : 'BS'}: ${money(amount)}.` : ''} Evidence: ${task.evidenceNote}.`}
          </Typography>
          {blocked && <Alert severity="info">{`Waits on ${blocked.account} ${blocked.title} (${nameOf(state, blocked.makerId)}), which must be completed first.`}</Alert>}
          {task.review === 'Sent back' && <Alert severity="warning" title="Sent back">{task.history.findLast((h) => h.kind === 'send_back')?.comment ?? ''}</Alert>}
          {task.dueBd < bd && c.done < c.total && <Alert severity="error">{`Overdue: due ${bdLabel(task.dueBd)}.`}</Alert>}
          <TableContainer>
            <Table size="sm" aria-label="Checklist points">
              <TableHead>
                <TableRow>
                  <TableCell>SL</TableCell>
                  <TableCell>Checklist point</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Evidence</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {task.points.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.slNo}</TableCell>
                    <TableCell>
                      <Stack spacing={0.5}>
                        <Typography variant="body2">{p.text}</Typography>
                        {p.aiPossiblyNa && p.status !== 'Not applicable' && (
                          <Typography variant="caption" color="text.secondary">{`Possibly not applicable: ${p.aiPossiblyNa}`}</Typography>
                        )}
                        {p.naReason && (
                          <Typography variant="caption" color="text.secondary">
                            {`NA reason: ${p.naReason} · ${p.naApprovedBy ? `approved by ${nameOf(state, p.naApprovedBy)}` : 'waiting for checker approval'}`}
                          </Typography>
                        )}
                        {p.naReason && !p.naApprovedBy && isChecker && (
                          <Stack direction="row" spacing={1}>
                            <Button size="sm" onClick={() => report(run((s, u) => approveNa(s, u, task.id, p.id, true)), 'Not applicable approved.')}>
                              Approve NA
                            </Button>
                            <Button size="sm" variant="secondary" appearance="outline" onClick={() => report(run((s, u) => approveNa(s, u, task.id, p.id, false, 'Please complete this point.')), 'NA rejected; the point is back to In process.')}>
                              Reject NA
                            </Button>
                          </Stack>
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ minWidth: 170 }}>
                      {editable ? (
                        <Select aria-label={`Status of point ${p.slNo}`} value={p.status} onChange={(e) => setStatus(p.id, POINT_STATUSES.find((x) => x === e.target.value) ?? p.status)}>
                          {POINT_STATUSES.map((s) => (
                            <MenuItem key={s} value={s}>
                              {s}
                            </MenuItem>
                          ))}
                        </Select>
                      ) : (
                        <Tag size="sm" variant={POINT_TAG[p.status]} label={p.status} />
                      )}
                    </TableCell>
                    <TableCell sx={{ minWidth: 200 }}>
                      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                        {p.evidence.map((e) => (
                          <Stack key={e.id} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                            <Tooltip title={`${formatBytes(e.size)} · ${nameOf(state, e.uploadedBy)} · ${stamp(e.at)} · SHA-256 ${e.sha256.slice(0, 16)}…`}>
                              <Tag size="sm" variant="secondary" icon={<FileIcon />} label={e.name} />
                            </Tooltip>
                            {editable && (
                              <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Remove ${e.name}`} onClick={() => report(run((s, u) => removeEvidence(s, u, task.id, p.id, e.id)), 'Evidence removed.')}>
                                <XIcon />
                              </IconButton>
                            )}
                          </Stack>
                        ))}
                        {editable && (
                          <Button
                            size="sm"
                            variant="secondary"
                            appearance="text"
                            startIcon={<PaperclipIcon />}
                            onClick={() => {
                              setEvidenceFor(p.id);
                              fileInput.current?.click();
                            }}
                          >
                            Add evidence
                          </Button>
                        )}
                        {!editable && p.evidence.length === 0 && (
                          <Typography variant="caption" color="text.secondary">
                            {p.evidenceRequired ? 'Required' : '—'}
                          </Typography>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <input
            ref={fileInput}
            type="file"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              const pid = evidenceFor;
              if (!f || !pid) return;
              void sha256Hex(f).then((h) => report(run((s, u) => addEvidence(s, u, task.id, pid, { name: f.name, size: f.size, sha256: h })), `${f.name} attached. Its SHA-256 fingerprint is stored with it.`));
            }}
          />
          {task.matchNote && <Alert severity="info">{task.matchNote}</Alert>}
          {isManager && !locked && (
            <Stack
              component="form"
              direction="row"
              spacing={1}
              onSubmit={(e) => {
                e.preventDefault();
                if (report(run((s, u) => addManagerPoint(s, u, task.id, newPoint)), 'Checklist point added and the maker notified.')) setNewPoint('');
              }}
            >
              <TextField placeholder="Add a checklist point for this account (this month only)" value={newPoint} onChange={(e) => setNewPoint(e.target.value)} fullWidth />
              <Button type="submit" size="sm" variant="secondary" appearance="outline" startIcon={<PlusIcon />}>
                Add point
              </Button>
            </Stack>
          )}
          {task.history.length > 0 && (
            <Box>
              <Typography variant="caption" color="text.secondary">
                {task.history.map((h) => `${h.kind.replace('_', ' ')} by ${nameOf(state, h.userId)} ${stamp(h.at)}${h.comment ? ` (“${h.comment}”)` : ''}`).join(' · ')}
              </Typography>
            </Box>
          )}
        </Stack>
      </CardContent>
      <CardActions>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {`${c.done} of ${c.total} points done`}
        </Typography>
        {isMaker && editable && (
          <Button disabled={c.done < c.total} onClick={() => report(run((s, u) => submitTask(s, u, task.id)), `Submitted to ${nameOf(state, task.checkerId)} for review.`)}>
            Submit for review
          </Button>
        )}
        {isChecker && task.review === 'Submitted for review' && (
          <>
            <Button variant="secondary" appearance="outline" onClick={() => setBack(true)}>
              Send back
            </Button>
            <Button onClick={() => report(run((s, u) => approveTask(s, u, task.id)), 'Approved.')}>Approve</Button>
          </>
        )}
        {second === user.id && awaitingSecond(task) && <Button onClick={() => report(run((s, u) => secondSignoff(s, u, task.id)), 'Second sign-off recorded.')}>Give second sign-off</Button>}
      </CardActions>
      <ReasonDialog
        open={na !== null}
        title="Mark as Not applicable"
        help={`A reason is required. ${nameOf(state, task.checkerId)} approves it before the point counts as done.`}
        label="Why does this point not apply this month?"
        confirm="Mark Not applicable"
        onClose={() => setNa(null)}
        onConfirm={(reason) => {
          const pid = na;
          return pid ? report(run((s, u) => setPointStatus(s, u, task.id, pid, 'Not applicable', reason)), 'Marked Not applicable and sent for approval.') : false;
        }}
      />
      <ReasonDialog open={back} title="Send back to the maker" label="What needs to change?" confirm="Send back" onClose={() => setBack(false)} onConfirm={(reason) => report(run((s, u) => sendBack(s, u, task.id, reason)), `Sent back to ${nameOf(state, task.makerId)}.`)} />
    </Card>
  );
}
