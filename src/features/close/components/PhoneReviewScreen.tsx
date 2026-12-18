import { Alert, Box, Button, Card, CardContent, Stack, Tag, Typography, useSnackbar } from '@neofloai/atoms';
import { FileIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths, pathTo } from '@/shared/config/paths';

import { approveTask, secondSignoff, sendBack } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { accountAmount, accountOf, awaitingSecond, countPoints, nameOf, reviewQueue, secondSigner } from '../model/close';
import { taskLink } from '../model/access';
import { useClose } from '../state/useClose';
import { money, POINT_TAG } from './display';
import { ReasonDialog } from './ReasonDialog';

/**
 * Review on a phone (AT-34): the account, its points and evidence in one
 * narrow column, with Approve and Send back. Moves to the next item in
 * the reviewer's queue.
 */
export function PhoneReviewScreen({ taskId }: { taskId: string }) {
  const { state, period, user, run } = useClose();
  const navigate = useNavigate();
  const { success, error } = useSnackbar();
  const [back, setBack] = useState(false);
  const task = period.tasks.find((t) => t.id === taskId) ?? state.periods.flatMap((p) => p.tasks).find((t) => t.id === taskId);
  const queue = reviewQueue(state, period, user.id);
  if (!task) return <Alert severity="warning">This item no longer exists.</Alert>;
  const acc = accountOf(state, task.account);
  const amt = accountAmount(state, period, acc);
  const c = countPoints(task.points);
  const second = awaitingSecond(task);
  const mine = second ? secondSigner(state, task) === user.id : task.checkerId === user.id && task.review === 'Submitted for review';
  const next = () => {
    const n = reviewQueue(state, period, user.id).find((t) => t.id !== task.id);
    void navigate(n ? pathTo(paths.review, { taskId: n.id }) : paths.dashboard);
  };
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) {
      success(r.info ?? ok);
      next();
    } else error(r.error);
    return r.ok;
  };
  return (
    <Box sx={{ maxWidth: 440, mx: 'auto', p: 2 }}>
      <Stack spacing={2}>
        <Typography variant="caption" color="text.secondary">{`Review ${Math.max(1, queue.findIndex((t) => t.id === task.id) + 1)} of ${Math.max(queue.length, 1)}`}</Typography>
        <Stack spacing={0.5}>
          <Typography variant="h4" component="h1">{`${task.account} ${acc?.name ?? ''}`}</Typography>
          <Typography variant="body2" color="text.secondary">{`${task.title} · maker ${nameOf(state, task.makerId)} · due ${bdLabel(task.dueBd)}`}</Typography>
          {amt !== undefined && <Typography variant="h5">{money(amt)}</Typography>}
          <Stack direction="row" spacing={1}>
            <Tag size="sm" variant={second ? 'information' : 'warning'} label={second ? 'Second sign-off' : task.review} />
            {task.keyControl && <Tag size="sm" variant="orange" label="Key control" />}
          </Stack>
        </Stack>
        <Typography variant="body2">{`${c.done} of ${c.total} points done`}</Typography>
        {task.points.map((p) => (
          <Card key={p.id}>
            <CardContent>
              <Stack spacing={1}>
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2">{`${p.slNo}. ${p.text}`}</Typography>
                  <Tag size="sm" variant={POINT_TAG[p.status]} label={p.status} />
                </Stack>
                {p.naReason && <Typography variant="caption" color="text.secondary">{`NA: ${p.naReason}`}</Typography>}
                {p.evidence.map((e) => (
                  <Tag key={e.id} size="sm" variant="secondary" icon={<FileIcon />} label={`${e.name} · ${stamp(e.at)}`} />
                ))}
              </Stack>
            </CardContent>
          </Card>
        ))}
        {task.messages.length > 0 && (
          <Typography variant="body2" color="text.secondary">{`Last message, ${nameOf(state, task.messages[task.messages.length - 1]?.userId)}: “${task.messages[task.messages.length - 1]?.body ?? ''}”`}</Typography>
        )}
        {mine ? (
          <Stack direction="row" spacing={1}>
            <Button fullWidth variant="secondary" appearance="outline" size="lg" onClick={() => setBack(true)} disabled={second}>
              Send back
            </Button>
            <Button fullWidth size="lg" onClick={() => act((s, u) => (second ? secondSignoff(s, u, task.id) : approveTask(s, u, task.id)), second ? 'Second sign-off recorded.' : 'Approved.')}>
              {second ? 'Sign off' : 'Approve'}
            </Button>
          </Stack>
        ) : (
          <Alert severity="info">{task.review === 'Approved' && !second ? 'Already approved.' : 'This item is not waiting for you.'}</Alert>
        )}
        <Button variant="secondary" appearance="text" onClick={() => void navigate(taskLink(task.id))}>
          Open full checklist and chat
        </Button>
      </Stack>
      <ReasonDialog open={back} title="Send back" label="What needs to change?" confirm="Send back" onClose={() => setBack(false)} onConfirm={(reason) => act((s, u) => sendBack(s, u, task.id, reason), 'Sent back.')} />
    </Box>
  );
}
