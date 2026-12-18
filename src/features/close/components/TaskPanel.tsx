import { Alert, Box, Button, Card, CardActions, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { PaperclipIcon, PlusIcon, SparkleIcon } from '@neofloai/atoms/icons';
import { useRef, useState } from 'react';

import { sha256Hex } from '@/shared/lib/hash';

import { addEvidence, addManagerPoint, approveNa, approveTask, removeEvidence, secondSignoff, sendBack, setPointStatus, submitTask } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { accountAmount, accountOf, awaitingSecond, backupFor, bdNow, countPoints, headLabel, managedTeams, nameOf, needsSecondSignoff, secondSigner, teamArea, waitingOn } from '../model/close';
import type { CloseTask, PointStatus } from '../model/types';
import { useClose } from '../state/useClose';
import { money, POINT_STATUSES, POINT_TAG, REVIEW_TAG } from './display';
import { EvidenceLink } from './EvidenceLink';
import { ReasonDialog } from './ReasonDialog';

/** Files up to this size are kept in the browser so a checker can open them (A-08). */
const KEEP_BYTES = 400_000;

async function readDataUrl(f: File): Promise<string | undefined> {
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return `data:${f.type || 'application/octet-stream'};base64,${btoa(bin)}`;
  } catch {
    return undefined;
  }
}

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
  const withChecker = task.review === 'Submitted for review' || task.review === 'Approved';
  // A-07: no Add point once a head is with the checker or approved, except the Controller, who reopens it with a reason.
  const canAddPoint = isManager && !locked && (!withChecker || user.role === 'Controller');
  const [reopening, setReopening] = useState(false);
  const [signing, setSigning] = useState(false);
  const [backSecond, setBackSecond] = useState(false);
  const [signNote, setSignNote] = useState('');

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
        title={headLabel(state, task)}
        subheader={`${teamArea(state, task)} · maker ${nameOf(state, task.makerId)} · checker ${nameOf(state, task.checkerId)}${second ? ` · second sign-off ${nameOf(state, second)}` : ''} · due ${bdLabel(task.dueBd)}`}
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
                    <TableCell sx={{ whiteSpace: 'normal' }}>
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
                    <TableCell sx={{ minWidth: 150 }}>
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
                    <TableCell sx={{ minWidth: 160, whiteSpace: 'normal' }}>
                      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                        {p.evidence.map((e) => (
                          <EvidenceLink key={e.id} ev={e} task={task} onRemove={editable ? () => report(run((s, u) => removeEvidence(s, u, task.id, p.id, e.id)), 'Evidence removed.') : undefined} />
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
              void Promise.all([sha256Hex(f), f.size <= KEEP_BYTES ? readDataUrl(f) : Promise.resolve(undefined)]).then(([h, dataUrl]) =>
                report(run((s, u) => addEvidence(s, u, task.id, pid, { name: f.name, size: f.size, sha256: h, dataUrl, mime: f.type || undefined })), `${f.name} attached. Its SHA-256 fingerprint is stored with it.`),
              );
            }}
          />
          {task.matchNote && <Alert severity="info">{task.matchNote}</Alert>}
          {canAddPoint && (
            <Stack
              component="form"
              direction="row"
              spacing={1}
              onSubmit={(e) => {
                e.preventDefault();
                if (withChecker) {
                  setReopening(true);
                  return;
                }
                if (report(run((s, u) => addManagerPoint(s, u, task.id, newPoint)), 'Checklist point added and the maker notified.')) setNewPoint('');
              }}
            >
              <TextField placeholder={withChecker ? 'Add a point and reopen this head (Controller)' : 'Add a checklist point for this head (this month only)'} value={newPoint} onChange={(e) => setNewPoint(e.target.value)} fullWidth />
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
        {second === user.id && awaitingSecond(task) && (
          <>
            <Button variant="secondary" appearance="outline" onClick={() => setBackSecond(true)}>
              Send back
            </Button>
            <Button onClick={() => setSigning(true)}>Give second sign-off</Button>
          </>
        )}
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
      <ReasonDialog
        open={reopening}
        title="Add a point and reopen this head"
        help={`${task.account} is ${task.review === 'Approved' ? 'approved' : 'with the checker'}. Adding “${newPoint.trim()}” reopens it for ${nameOf(state, task.makerId)}; the approvals are given again.`}
        label="Why is the point needed now?"
        confirm="Add point and reopen"
        onClose={() => setReopening(false)}
        onConfirm={(reason) => {
          const ok = report(run((s, u) => addManagerPoint(s, u, task.id, newPoint, reason)), 'Point added; the head is reopened and the maker notified.');
          if (ok) setNewPoint('');
          return ok;
        }}
      />
      <ReasonDialog
        open={backSecond}
        title="Send back at second sign-off"
        help={`${nameOf(state, task.makerId)} (maker) and ${nameOf(state, task.checkerId)} (checker) are both notified. The head goes back to the maker.`}
        label="What needs to change?"
        confirm="Send back"
        onClose={() => setBackSecond(false)}
        onConfirm={(reason) => report(run((s, u) => sendBack(s, u, task.id, reason)), `Sent back to ${nameOf(state, task.makerId)}; ${nameOf(state, task.checkerId)} notified.`)}
      />
      <Dialog open={signing} onClose={() => setSigning(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Give second sign-off?</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography variant="body2">{`${task.account} · ${task.title}: ${c.done} of ${c.total} points done, approved by ${nameOf(state, task.checkerId)}. It then counts as Approved.`}</Typography>
            <TextField label="Comment (optional)" value={signNote} onChange={(e) => setSignNote(e.target.value)} multiline minRows={2} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="secondary" appearance="outline" onClick={() => setSigning(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (report(run((s, u) => secondSignoff(s, u, task.id, signNote)), 'Second sign-off recorded.')) {
                setSigning(false);
                setSignNote('');
              }
            }}
          >
            Give second sign-off
          </Button>
        </DialogActions>
      </Dialog>
      <ReasonDialog open={back} title="Send back to the maker" label="What needs to change?" confirm="Send back" onClose={() => setBack(false)} onConfirm={(reason) => report(run((s, u) => sendBack(s, u, task.id, reason)), `Sent back to ${nameOf(state, task.makerId)}.`)} />
    </Card>
  );
}
