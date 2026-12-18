import { Alert, Button, Card, CardContent, Grid, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, ToggleButton, ToggleButtonGroup, Typography } from '@neofloai/atoms';
import { SparkleIcon } from '@neofloai/atoms/icons';
import { useSearchParams } from 'react-router';

import { bdLabel } from '../model/calendar';
import { accountAmount, accountOf, awaitingSecond, bdNow, countPoints, managedTeams, myTasks, naQueue, reviewQueue, teamName, visibleTasks } from '../model/close';
import type { CloseTask } from '../model/types';
import { useClose } from '../state/useClose';
import { money, REVIEW_TAG } from './display';
import { PageIntro } from './PageIntro';
import { StatTile } from './StatTile';
import { TaskChat } from './TaskChat';
import { TaskPanel } from './TaskPanel';

type View = 'mine' | 'review' | 'team';

/**
 * The maker's and checker's working screen: every account assigned to the
 * person, the points on it and its chat. `?task=` opens one account.
 */
export function MyTasksScreen() {
  const { state, period, user } = useClose();
  const [params, setParams] = useSearchParams();
  const bd = bdNow(state, period);
  const mine = myTasks(state, period, user.id);
  const reviews = reviewQueue(state, period, user.id);
  const naWaiting = naQueue(state, period, user.id);
  const teams = managedTeams(state, user.id);
  const teamTasks = visibleTasks(state, period, user.id).filter((t) => teams.includes(t.team));
  const defaultView: View = mine.length ? 'mine' : reviews.length ? 'review' : 'team';
  const view: View = params.get('view') === 'review' ? 'review' : params.get('view') === 'team' ? 'team' : params.get('view') === 'mine' ? 'mine' : defaultView;
  const list = view === 'mine' ? mine : view === 'review' ? [...reviews, ...naWaiting.map((n) => n.task).filter((t) => !reviews.includes(t))] : teamTasks;
  const selectedId = params.get('task');
  const all = visibleTasks(state, period, user.id);
  const selected = all.find((t) => t.id === selectedId) ?? period.tasks.find((t) => t.id === selectedId && (t.makerId === user.id || t.checkerId === user.id));
  const c = countPoints(mine.flatMap((t) => t.points));
  const dueToday = mine.filter((t) => t.dueBd === bd && countPoints(t.points).done < t.points.length).length;
  const overdue = mine.filter((t) => t.dueBd < bd && countPoints(t.points).done < t.points.length).length;
  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v === null) next.delete(k);
    else next.set(k, v);
    setParams(next);
  };

  const row = (t: CloseTask) => {
    const acc = accountOf(state, t.account);
    const amt = accountAmount(state, period, acc);
    const tc = countPoints(t.points);
    return (
      <TableRow key={t.id} hover selected={t.id === selectedId} onClick={() => set('task', t.id)} sx={{ cursor: 'pointer' }}>
        <TableCell>
          <Stack spacing={0.25}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {`${t.account} ${acc?.name ?? ''}`}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t.title}
            </Typography>
          </Stack>
        </TableCell>
        <TableCell secondary>{`${teamName(state, t.team)} · ${t.area}`}</TableCell>
        <TableCell align="right">{amt === undefined ? '—' : money(amt)}</TableCell>
        <TableCell sx={{ minWidth: 140 }}>
          <Stack spacing={0.5}>
            <LinearProgress variant="determinate" value={tc.total ? (tc.done / tc.total) * 100 : 0} color={tc.done === tc.total ? 'success' : 'primary'} />
            <Typography variant="caption" color="text.secondary">{`${tc.done} of ${tc.total} points`}</Typography>
          </Stack>
        </TableCell>
        <TableCell>
          <Typography variant="body2" color={t.dueBd < bd && tc.done < tc.total ? 'error' : undefined}>
            {bdLabel(t.dueBd)}
          </Typography>
        </TableCell>
        <TableCell>
          <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
            {t.source === 'Suggested' && <Tag size="sm" variant="purple" icon={<SparkleIcon />} label="Suggested" />}
            <Tag size="sm" variant={REVIEW_TAG[t.review]} label={awaitingSecond(t) ? 'Second sign-off' : t.review} />
          </Stack>
        </TableCell>
        <TableCell>
          <Button size="sm" variant="secondary" appearance="outline" onClick={() => set('task', t.id)}>
            Open checklist
          </Button>
        </TableCell>
      </TableRow>
    );
  };

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro title="My tasks" subtitle={`${user.name} · ${user.checklistRole}. Work each point in the ERP, attach the evidence here, then submit for review.`} />
      {(mine.length > 0 || view === 'mine') && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatTile label="Points done" value={`${c.done} of ${c.total}`} hint="points done, NA included" />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatTile label="Due today" value={dueToday} hint={`accounts due ${bdLabel(Math.max(-3, Math.min(6, bd)))}`} />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatTile label="Overdue" value={overdue} hint="accounts past their due day" tone={overdue ? 'error' : 'default'} />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatTile label="Reviews" value={reviews.length} hint="waiting for you as checker" />
          </Grid>
        </Grid>
      )}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <ToggleButtonGroup
          appearance="segmented"
          exclusive
          value={view}
          onChange={(_, v: unknown) => {
            if (v === 'mine' || v === 'review' || v === 'team') set('view', v);
          }}
          aria-label="Which tasks"
        >
          <ToggleButton value="mine">{`Assigned to me (${mine.length})`}</ToggleButton>
          <ToggleButton value="review">{`To review (${reviews.length + naWaiting.length})`}</ToggleButton>
          {teams.length > 0 && <ToggleButton value="team">{`My teams (${teamTasks.length})`}</ToggleButton>}
        </ToggleButtonGroup>
      </Stack>
      {list.length === 0 ? (
        <Alert severity="info">{view === 'mine' ? (period.releases.length ? 'Nothing is assigned to you this month.' : 'The checklist has not been released yet. You will be notified when it is.') : 'Nothing waits for you.'}</Alert>
      ) : (
        <Card>
          <TableContainer>
            <Table aria-label="Tasks">
              <TableHead>
                <TableRow>
                  <TableCell>Account</TableCell>
                  <TableCell>Area</TableCell>
                  <TableCell align="right">Amount as per BS / P&L</TableCell>
                  <TableCell>Progress</TableCell>
                  <TableCell>Due</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>{list.map(row)}</TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
      {selectedId && !selected && <Alert severity="warning">That task is not visible to you.</Alert>}
      {selected && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <TaskPanel key={selected.id} task={selected} />
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <TaskChat key={selected.id} task={selected} autoFocus={params.get('chat') === '1'} />
          </Grid>
        </Grid>
      )}
      {!selected && list.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary">
              Open a checklist to update its points, attach evidence and talk to the team.
            </Typography>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
