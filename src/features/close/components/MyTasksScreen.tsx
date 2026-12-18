import { Alert, Button, Card, Grid, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, Typography } from '@neofloai/atoms';
import { SparkleIcon } from '@neofloai/atoms/icons';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

import { taskLink } from '../model/access';
import { bdLabel } from '../model/calendar';
import { accountAmount, accountOf, awaitingSecond, bdNow, countPoints, headLabel, isOverdue, myTasks, reviewQueue, teamArea } from '../model/close';
import type { CloseTask } from '../model/types';
import { useClose } from '../state/useClose';
import { clickSx, money, REVIEW_TAG } from './display';
import { PageIntro } from './PageIntro';
import { StatTile } from './StatTile';

/**
 * The maker's list (C-01): only the heads assigned to the person. Each one
 * opens in the Checklist, where its points, evidence and chat live.
 */
export function MyTasksScreen() {
  const { state, period, user } = useClose();
  const navigate = useNavigate();
  const bd = bdNow(state, period);
  const mine = myTasks(state, period, user.id);
  const reviews = reviewQueue(state, period, user.id);
  const c = countPoints(mine.flatMap((t) => t.points));
  const open = (t: CloseTask) => void navigate(taskLink(t.id, 'my-tasks'));
  const dueToday = mine.filter((t) => t.dueBd === bd && countPoints(t.points).done < t.points.length).length;
  const overdue = mine.filter((t) => isOverdue(t, bd)).length;
  const sentBack = mine.filter((t) => t.review === 'Sent back').length;

  const row = (t: CloseTask) => {
    const amt = accountAmount(state, period, accountOf(state, t.account));
    const tc = countPoints(t.points);
    return (
      <TableRow key={t.id} hover onClick={() => open(t)} sx={clickSx(() => open(t))}>
        <TableCell sx={{ whiteSpace: 'normal' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {headLabel(state, t)}
          </Typography>
        </TableCell>
        <TableCell secondary>{teamArea(state, t)}</TableCell>
        <TableCell align="right">{amt === undefined ? '—' : money(amt)}</TableCell>
        <TableCell sx={{ minWidth: 140 }}>
          <Stack spacing={0.5}>
            <LinearProgress variant="determinate" value={tc.total ? (tc.done / tc.total) * 100 : 0} color={tc.done === tc.total ? 'success' : 'primary'} />
            <Typography variant="caption" color="text.secondary">{`${tc.done} of ${tc.total} points`}</Typography>
          </Stack>
        </TableCell>
        <TableCell>
          <Typography variant="body2" color={isOverdue(t, bd) ? 'error' : undefined}>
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
          <Button size="sm" variant="secondary" appearance="outline" onClick={() => open(t)}>
            Open checklist
          </Button>
        </TableCell>
      </TableRow>
    );
  };

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro title="My tasks" subtitle={`${user.name} · ${user.checklistRole}. Work each point in the ERP, attach the evidence in the Checklist, then submit for review.`} />
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Points done" value={`${c.done} of ${c.total}`} hint="points done, NA included" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Due today" value={dueToday} hint={`heads due ${bdLabel(Math.max(-3, Math.min(6, bd)))}`} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Overdue" value={overdue} hint="heads with points past due" tone={overdue ? 'error' : 'default'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Sent back to me" value={sentBack} tone={sentBack ? 'warning' : 'default'} />
        </Grid>
      </Grid>
      {reviews.length > 0 && (
        <Alert severity="info" action={<Button size="sm" onClick={() => void navigate(paths.toReview)}>Open To review</Button>}>
          {`${reviews.length} ${reviews.length === 1 ? 'head waits' : 'heads wait'} for your review.`}
        </Alert>
      )}
      <Typography variant="h6">{`Assigned to me (${mine.length})`}</Typography>
      {mine.length === 0 ? (
        <Alert severity="info">{period.releases.length ? 'Nothing is assigned to you this month.' : 'The checklist has not been released yet. You will be notified when it is.'}</Alert>
      ) : (
        <Card>
          <TableContainer>
            <Table size="sm" aria-label="Heads assigned to me">
              <TableHead>
                <TableRow>
                  <TableCell>Account and head</TableCell>
                  <TableCell>Team</TableCell>
                  <TableCell align="right">Amount as per BS / P&L</TableCell>
                  <TableCell>Progress</TableCell>
                  <TableCell>Due</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>{mine.map(row)}</TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </Stack>
  );
}
