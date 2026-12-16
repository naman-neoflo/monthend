import { Alert, Box, Button, Card, CardHeader, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@neofloai/atoms';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';

import { pathTo, paths } from '@/shared/config/paths';
import { formatLong, formatShort } from '@/shared/lib/workday';

import { periodName } from '../model/events';
import { waitingMessage } from '../model/handoff';
import { shortName } from '../model/people';
import type { TaskView } from '../model/status';
import { acknowledgeCalendar } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { HandoffTag } from './HandoffTag';
import { OutOfOfficeDialog } from './OutOfOfficeDialog';
import { Screen } from './Screen';
import { TaskStatusTag } from './TaskStatusTag';
import { TONE_SX } from './tones';
import { useRun } from './useRun';

interface Section {
  key: string;
  title: string;
  hint: string;
  rows: TaskView[];
}

/** Every person's own list: what to start now, what is under way, what waits for someone else. */
export function MyTasksScreen() {
  const { state, period, allViews, user, asOf, hidden } = useClosure();
  const run = useRun();
  const [away, setAway] = useState(false);
  const me = user?.id ?? '';
  const byRef = new Map(allViews.map((v) => [v.task.ref, v]));
  const mine = allViews.filter((v) => v.task.ownerId === me);
  const open = mine.filter((v) => v.status !== 'complete');
  const overdue = open.filter((v) => v.overdue);
  const notLate = open.filter((v) => !v.overdue);
  const sections: Section[] = [
    { key: 'overdue', title: 'Overdue', hint: 'Past the due date with steps still open', rows: overdue },
    { key: 'ready', title: 'Ready now', hint: 'Every input is done: you can start', rows: notLate.filter((v) => v.handoff.state === 'ready') },
    { key: 'progress', title: 'In progress', hint: 'Work under way', rows: notLate.filter((v) => v.handoff.state === 'in_progress' || v.handoff.state === 'started_early') },
    { key: 'waiting', title: 'Waiting', hint: 'Starts when the tasks it waits for are complete', rows: notLate.filter((v) => v.handoff.state === 'waiting') },
    {
      key: 'upcoming',
      title: 'Upcoming as backup or reviewer',
      hint: 'Tasks you back up or review',
      rows: allViews.filter((v) => v.status !== 'complete' && v.task.ownerId !== me && (v.task.backupId === me || v.task.reviewerId === me)),
    },
  ];
  const acked = period.acknowledgements.find((a) => a.userId === me);
  const done = mine.length - open.length;

  return (
    <Screen
      eyebrow={`${periodName(period)} close · ${user?.name ?? ''} · ${user?.title ?? ''}`}
      title="My tasks"
      actions={
        <Button variant="secondary" appearance="outline" onClick={() => setAway(true)}>
          Out of office
        </Button>
      }
    >
      {hidden && <Alert severity="info" title={`${periodName(period)} is not published yet`}>The Controller is preparing the calendar. Your tasks appear here once it is published.</Alert>}
      {!hidden && period.status !== 'draft' && mine.length > 0 && (
        <Alert
          severity={acked ? 'success' : 'info'}
          title={acked ? `You confirmed your ${periodName(period)} tasks` : `${periodName(period)} close is published: you have ${mine.length} tasks`}
          action={
            acked ? undefined : (
              <Button size="sm" onClick={() => run('Thanks: the Controller can see you have confirmed.', acknowledgeCalendar)}>
                Got it
              </Button>
            )
          }
        >
          {acked ? `On ${formatLong(acked.at.slice(0, 10))}. ${done} of ${mine.length} done.` : `First due ${formatLong(mine.map((v) => v.due).toSorted()[0] ?? asOf)}. Press Got it to confirm you have seen them.`}
        </Alert>
      )}
      {state.outOfOffice
        .filter((o) => o.userId === me && o.to >= asOf)
        .map((o) => (
          <Alert key={o.id} severity="info">{`Out of office ${formatShort(o.from)} – ${formatShort(o.to)}: tasks due then go to your backup.`}</Alert>
        ))}
      {!hidden &&
        sections.map((sec) => (
          <Card key={sec.key} component="section">
            <CardHeader title={`${sec.title} (${sec.rows.length})`} subheader={sec.hint} />
            {sec.rows.length > 0 && (
              <TableContainer>
                <Table size="sm">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: '40%' }}>Task</TableCell>
                      <TableCell>Due</TableCell>
                      <TableCell align="right">Steps</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Hand-off</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {sec.rows.map((v) => (
                      <TableRow key={v.task.ref}>
                        <TableCell
                          sx={{ whiteSpace: 'normal' }}
                          secondary={
                            v.handoff.open.length
                              ? `${waitingMessage(v.handoff.open)} · ${[...new Set(v.handoff.open.map((r) => shortName(state.users, byRef.get(r)?.task.ownerId)))].join(', ')}`
                              : sec.key === 'upcoming'
                                ? `${v.task.backupId === me ? 'Backup' : 'Reviewer'} · owner ${shortName(state.users, v.task.ownerId)}`
                                : undefined
                          }
                        >
                          <Link component={RouterLink} to={pathTo(paths.task, { ref: v.task.ref })} sx={{ fontWeight: 600 }}>
                            {`${v.task.ref} ${v.task.name}`}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Box component="span" sx={v.overdue ? TONE_SX.warning : undefined}>
                            {formatShort(v.due)}
                          </Box>
                        </TableCell>
                        <TableCell align="right">{`${v.done}/${v.total}`}</TableCell>
                        <TableCell>
                          <TaskStatusTag status={v.status} overdue={v.overdue} />
                        </TableCell>
                        <TableCell>
                          <HandoffTag handoff={v.handoff} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        ))}
      {!hidden && mine.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          You own no tasks in this close.
        </Typography>
      )}
      {away && <OutOfOfficeDialog userId={me} onClose={() => setAway(false)} />}
    </Screen>
  );
}
