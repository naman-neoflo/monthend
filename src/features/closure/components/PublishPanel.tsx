import { Alert, Box, Button, Card, CardContent, CardHeader, IconButton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, Typography } from '@neofloai/atoms';
import { TrashIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { formatLong, formatShort } from '@/shared/lib/workday';

import { periodName } from '../model/events';
import { isController, shortName } from '../model/people';
import { publishCalendar, publishPlan, removeOutOfOffice, unconfirmed } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { OutOfOfficeDialog } from './OutOfOfficeDialog';
import { TONE_SX } from './tones';
import { useRun } from './useRun';

/**
 * Publish calendar: who gets which tasks, what would stop publishing, and
 * after publishing who has confirmed.
 */
export function PublishPanel() {
  const { state, period, user } = useClosure();
  const run = useRun();
  const [away, setAway] = useState<string | null>(null);
  const plan = publishPlan(state, period);
  const admin = isController(user);
  const draft = period.status === 'draft';
  const waiting = unconfirmed(state, period);
  const confirmed = plan.people.length - waiting.length;

  return (
    <Card component="section">
      <CardHeader
        title="Publish calendar"
        subheader={
          draft
            ? `Draft: only the Controller sees ${periodName(period)}. Publishing fixes the dates and tells each person their tasks (in the app and by email, with a calendar file).`
            : `Published ${period.publishedAt ? formatLong(period.publishedAt.slice(0, 10)) : ''} by ${shortName(state.users, period.publishedBy)} · ${confirmed} of ${plan.people.length} confirmed`
        }
        action={
          draft ? (
            <Button disabled={!admin || plan.blocked} onClick={() => run(null, publishCalendar)}>
              Publish calendar
            </Button>
          ) : (
            <Tag size="sm" variant={waiting.length ? 'warning' : 'success'} label={waiting.length ? `${waiting.length} not confirmed` : 'Everyone confirmed'} />
          )
        }
      />
      {plan.warnings.length > 0 && (
        <CardContent>
          <Stack sx={{ gap: 1 }}>
            {plan.warnings.map((w) => (
              <Alert key={w.text} severity={w.blocking ? 'error' : 'warning'}>
                {w.text}
              </Alert>
            ))}
          </Stack>
        </CardContent>
      )}
      {!draft && waiting.length > 0 && (
        <CardContent>
          <Alert severity="warning" title="Not confirmed yet">
            {`${waiting.map((id) => shortName(state.users, id)).join(', ')} ${waiting.length === 1 ? 'has' : 'have'} not pressed “Got it”. A reminder goes out in each morning's digest from one working day after publishing.`}
          </Alert>
        </CardContent>
      )}
      <TableContainer>
        <Table size="sm">
          <TableHead>
            <TableRow>
              <TableCell>Person</TableCell>
              <TableCell align="right">Tasks</TableCell>
              <TableCell>First due</TableCell>
              <TableCell>Last due</TableCell>
              <TableCell>Confirmed</TableCell>
              <TableCell>Out of office</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {plan.people.map((p) => {
              const u = state.users.find((x) => x.id === p.userId);
              const ooo = state.outOfOffice.filter((o) => o.userId === p.userId);
              return (
                <TableRow key={p.userId}>
                  <TableCell secondary={`${u?.title ?? ''} · ${u?.email ?? ''}`}>{u?.name ?? p.userId}</TableCell>
                  <TableCell align="right">
                    <Box component="span" title={p.tasks.map((t) => t.ref).join(', ')}>
                      {p.tasks.length}
                    </Box>
                  </TableCell>
                  <TableCell>{formatShort(p.first)}</TableCell>
                  <TableCell>{formatShort(p.last)}</TableCell>
                  <TableCell>
                    {draft ? (
                      '—'
                    ) : p.acknowledgedAt ? (
                      <Box component="span" sx={TONE_SX.success}>{`Got it · ${formatShort(p.acknowledgedAt.slice(0, 10))}`}</Box>
                    ) : (
                      <Box component="span" sx={TONE_SX.warning}>
                        Not yet
                      </Box>
                    )}
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 0.5, alignItems: 'center', flexWrap: 'wrap' }}>
                      {ooo.map((o) => (
                        <Stack key={o.id} direction="row" sx={{ alignItems: 'center' }}>
                          <Typography variant="body2">{`${formatShort(o.from)}–${formatShort(o.to)}`}</Typography>
                          {admin && (
                            <IconButton size="sm" variant="secondary" appearance="text" aria-label="Remove out of office" onClick={() => run(null, removeOutOfOffice, o.id)}>
                              <TrashIcon />
                            </IconButton>
                          )}
                        </Stack>
                      ))}
                      {admin && (
                        <Button size="sm" variant="secondary" appearance="text" onClick={() => setAway(p.userId)}>
                          + Add
                        </Button>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {away && <OutOfOfficeDialog userId={away} onClose={() => setAway(null)} />}
    </Card>
  );
}
