import { Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, Typography, useSnackbar } from '@neofloai/atoms';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { taskLink } from '../model/access';
import { approveTask, secondSignoff, sendBack } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { accountAmount, accountOf, countPoints, headLabel, nameOf, teamArea, toReview } from '../model/close';
import type { ReviewItem } from '../model/close';
import { useClose } from '../state/useClose';
import { money } from './display';
import { PageIntro } from './PageIntro';
import { ReasonDialog } from './ReasonDialog';

const PHONE = '@media (max-width: 767px)';

/**
 * Everything waiting on this reviewer (C-07): first-level reviews, and for
 * the Controller and CFO the second sign-offs (A-03). Oldest first; a head
 * past its due day shows in red. On a phone each head is a card that
 * approves in two taps (A-10).
 */
export function ToReviewScreen() {
  const { state, period, user, run } = useClose();
  const navigate = useNavigate();
  const { success, error } = useSnackbar();
  const { first, second } = toReview(state, period, user.id);
  const [approving, setApproving] = useState<{ item: ReviewItem; level: 'first' | 'second' } | null>(null);
  const [back, setBack] = useState<ReviewItem | null>(null);
  const leader = user.role === 'Controller' || user.role === 'CFO';
  const report = (r: ReturnType<typeof run>, ok: string) => {
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };
  const approve = () => {
    if (!approving) return;
    const { item, level } = approving;
    const ok = report(run((s, u) => (level === 'first' ? approveTask(s, u, item.task.id) : secondSignoff(s, u, item.task.id))), level === 'first' ? 'Approved.' : 'Second sign-off recorded.');
    if (ok) setApproving(null);
  };

  const section = (title: string, items: ReviewItem[], level: 'first' | 'second', empty: string) => (
    <Stack spacing={1.5}>
      <Typography variant="h6">{`${title} (${items.length})`}</Typography>
      {items.length === 0 ? (
        <Alert severity="success">{empty}</Alert>
      ) : (
        <>
          <Card sx={{ [PHONE]: { display: 'none' } }}>
            <TableContainer>
              <Table size="sm" aria-label={title}>
                <TableHead>
                  <TableRow>
                    <TableCell>Account and head</TableCell>
                    <TableCell>Team</TableCell>
                    <TableCell>{level === 'first' ? 'Maker' : 'Maker / checker'}</TableCell>
                    <TableCell>{level === 'first' ? 'Submitted' : 'Approved'}</TableCell>
                    <TableCell>Complied · evidence</TableCell>
                    <TableCell>Due · waiting</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((it) => {
                    const k = countPoints(it.task.points);
                    return (
                      <TableRow key={it.task.id} hover>
                        <TableCell sx={{ whiteSpace: 'normal', minWidth: 180 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} color={it.overdue ? 'error' : undefined}>
                            {headLabel(state, it.task)}
                          </Typography>
                          {it.task.keyControl && <Tag size="sm" variant="orange" label="Key control" />}
                        </TableCell>
                        <TableCell secondary sx={{ whiteSpace: 'normal' }}>{teamArea(state, it.task)}</TableCell>
                        <TableCell secondary sx={{ whiteSpace: 'normal' }}>{level === 'first' ? nameOf(state, it.task.makerId) : `${nameOf(state, it.task.makerId)} / ${nameOf(state, it.task.checkerId)}`}</TableCell>
                        <TableCell secondary sx={{ whiteSpace: 'normal' }}>{stamp(it.since)}</TableCell>
                        <TableCell>{`${k.done} of ${k.total} · ${it.evidence} ${it.evidence === 1 ? 'file' : 'files'}`}</TableCell>
                        <TableCell sx={it.overdue ? { color: 'error.main', fontWeight: 600 } : undefined}>{`${bdLabel(it.task.dueBd)} · ${it.days === 0 ? 'under 1 d' : `${it.days} d`}`}</TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                            <Button size="sm" variant="secondary" appearance="text" onClick={() => void navigate(taskLink(it.task.id))}>
                              Open
                            </Button>
                            <Button size="sm" variant="secondary" appearance="outline" onClick={() => setBack(it)}>
                              Send back
                            </Button>
                            <Button size="sm" onClick={() => setApproving({ item: it, level })}>
                              {level === 'first' ? 'Approve' : 'Sign off'}
                            </Button>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
          <Stack spacing={1.5} sx={{ display: 'none', [PHONE]: { display: 'flex' } }}>
            {items.map((it) => {
              const k = countPoints(it.task.points);
              const amt = accountAmount(state, period, accountOf(state, it.task.account));
              return (
                <Card key={it.task.id}>
                  <CardContent>
                    <Stack spacing={1}>
                      <Typography variant="body1" sx={{ fontWeight: 600 }} color={it.overdue ? 'error' : undefined}>
                        {headLabel(state, it.task)}
                      </Typography>
                      <Typography variant="h5">{amt === undefined ? '—' : money(amt)}</Typography>
                      <Typography variant="body2">{`${k.done} of ${k.total} complied · ${it.evidence} ${it.evidence === 1 ? 'file' : 'files'}`}</Typography>
                      <Typography variant="caption" color="text.secondary">{`${nameOf(state, it.task.makerId)} · due ${bdLabel(it.task.dueBd)} · waiting ${it.days === 0 ? 'under 1 d' : `${it.days} d`}`}</Typography>
                      <Stack direction="row" spacing={1}>
                        <Button size="lg" variant="secondary" appearance="outline" fullWidth onClick={() => setBack(it)}>
                          Send back
                        </Button>
                        <Button size="lg" fullWidth onClick={() => setApproving({ item: it, level })}>
                          {level === 'first' ? 'Approve' : 'Sign off'}
                        </Button>
                      </Stack>
                      <Box>
                        <Button size="sm" variant="secondary" appearance="text" onClick={() => void navigate(taskLink(it.task.id))}>
                          Open points and evidence
                        </Button>
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        </>
      )}
    </Stack>
  );

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro title="To review" subtitle={`${first.length + second.length} waiting for ${user.name} · oldest first · red is past its due day`} />
      {section('Reviews waiting for me', first, 'first', 'No head is waiting for your review.')}
      {leader && section('Second sign-off', second, 'second', 'No key control or key estimate waits for your second sign-off.')}
      <Dialog open={approving !== null} onClose={() => setApproving(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{approving?.level === 'second' ? 'Give second sign-off?' : 'Approve this head?'}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{approving ? `${headLabel(state, approving.item.task)} · ${countPoints(approving.item.task.points).done} of ${approving.item.task.points.length} points complied, ${approving.item.evidence} evidence files.` : ''}</Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="secondary" appearance="outline" onClick={() => setApproving(null)}>
            Cancel
          </Button>
          <Button onClick={approve}>{approving?.level === 'second' ? 'Sign off' : 'Approve'}</Button>
        </DialogActions>
      </Dialog>
      <ReasonDialog
        open={back !== null}
        title="Send back"
        help={back && second.some((x) => x.task.id === back.task.id) ? `${nameOf(state, back.task.makerId)} (maker) and ${nameOf(state, back.task.checkerId)} (checker) are both notified.` : back ? `${nameOf(state, back.task.makerId)} is notified with your comment.` : ''}
        label="What needs to change?"
        confirm="Send back"
        onClose={() => setBack(null)}
        onConfirm={(reason) => (back ? report(run((s, u) => sendBack(s, u, back.task.id, reason)), `Sent back to ${nameOf(state, back.task.makerId)}.`) : false)}
      />
    </Stack>
  );
}
