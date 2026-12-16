import { Box, Button, Card, CardContent, CardHeader, Grid, LinearProgress, Link, Stack, Typography } from '@neofloai/atoms';
import { surface } from '@neofloai/atoms/tokens';
import { Link as RouterLink, useNavigate } from 'react-router';

import { pathTo, paths } from '@/shared/config/paths';
import { modeColor } from '@/shared/lib/modeColor';
import { dayLabel, formatDayShort, formatLong, formatShort } from '@/shared/lib/workday';

import { targetClose, workingDaysLeft } from '../model/calendar';
import { myTasks, pctLabel, recStatus } from '../model/status';
import { useClosure } from '../state/useClosure';
import { CloseTimeline } from './CloseTimeline';
import { Kpi } from './Kpi';
import { Panel } from './Panel';
import { Screen } from './Screen';
import { PhaseProgressTable } from './PhaseProgressTable';

const DUE_TODAY_SHOWN = 5;

/** Screen 1: the Controller's home. */
export function DashboardScreen() {
  const navigate = useNavigate();
  const { state, period, views, recs, scoped, totals, asOf, closeDay, user } = useClosure();
  const threshold = state.company.materialityThreshold;
  const statuses = recs.map((r) => recStatus(r, threshold));
  const reconciled = statuses.filter((s) => s === 'reconciled').length;
  const differences = statuses.filter((s) => s === 'difference').length;
  const target = targetClose(period, state.holidays);
  const left = workingDaysLeft(period, asOf, state.holidays);
  const overdue = views
    .filter((v) => v.overdue)
    .toSorted((a, b) => b.overdueSteps.length - a.overdueSteps.length || a.task.sortOrder - b.task.sortOrder)
    .flatMap((v) => v.overdueSteps.map((s) => ({ v, s })));
  const overduePhases = [...new Set(overdue.map((o) => o.v.task.phase))];
  const overdueDays = [...new Set(overdue.map((o) => dayLabel(o.v.task.closeDay)))];
  // Open tasks only: a task already Complete is not "due" any more.
  const dueToday = views.filter((v) => v.due === asOf && v.status !== 'complete').toSorted((a, b) => a.task.sortOrder - b.task.sortOrder);
  const byRef = new Map(views.map((v) => [v.task.ref, v]));
  const ready = views.filter((v) => v.handoff.state === 'ready');
  const blocked = views
    .filter((v) => v.handoff.state === 'waiting' || v.handoff.state === 'started_early')
    .map((v) => ({ v, late: v.handoff.open.filter((r) => byRef.get(r)?.overdue) }))
    .filter((b) => b.late.length > 0)
    .toSorted((a, b) => b.late.length - a.late.length || a.v.task.sortOrder - b.v.task.sortOrder);
  const mine = user ? myTasks(views, user.id, asOf) : [];
  const open = (ref: string) => void navigate(pathTo(paths.task, { ref }));
  const checklist = (query: Record<string, string> = {}) => {
    const q = new URLSearchParams(query).toString();
    void navigate(q ? `${paths.checklist}?${q}` : paths.checklist);
  };

  return (
    <Screen
      showScope
      eyebrow={`${state.company.name} · Month-end ${formatDayShort(period.monthEnd)}, ${period.monthEnd.slice(0, 4)}`}
      title="Close dashboard"
      actions={
        <>
          <Typography variant="body2" color="text.secondary">
            Status as of <b>{formatLong(asOf)}</b>
          </Typography>
          <Button variant="secondary" appearance="outline" onClick={() => window.print()}>
            Export dashboard
          </Button>
          <Button onClick={() => void navigate(paths.myTasks)}>{`Open my tasks (${mine.length})`}</Button>
        </>
      }
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Steps complete" onClick={() => checklist()} value={pctLabel(totals.pct)} detail={`${totals.complete + totals.na} of ${totals.steps} (incl. ${totals.na} N/A)`}>
            <Box sx={{ mt: 1.5 }}>
              <LinearProgress variant="determinate" value={totals.pct * 100} />
            </Box>
          </Kpi>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Tasks complete" onClick={() => checklist({ status: 'complete' })} value={totals.tasksComplete} of={`/ ${totals.tasks}`} detail={`${totals.tasksInProgress} in progress · ${totals.tasksNotStarted} not started`} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi
            label="Overdue steps"
            onClick={() => checklist({ overdue: '1' })}
            value={totals.overdue}
            tone={totals.overdue > 0 ? 'warning' : 'success'}
            detail={totals.overdue === 0 ? 'Nothing past due' : `${overduePhases.length === 1 ? `All in Phase ${overduePhases[0] ?? ''}` : `${overduePhases.length} phases`} · due ${overdueDays.join(', ')}`}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Accounts reconciled" onClick={() => void navigate(differences > 0 ? `${paths.reconciliations}?status=difference` : paths.reconciliations)} value={reconciled} of={`/ ${recs.length}`} detail={`${differences} with difference${differences === 1 ? '' : 's'}`} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Target close (D+5)" onClick={() => void navigate(paths.setup)} value={formatShort(target)} detail={`${left} working day${left === 1 ? '' : 's'} left · today is ${dayLabel(closeDay)}`} />
        </Grid>
      </Grid>

      <Panel title="Close timeline" action={<Typography variant="body2" color="text.secondary">Working days from month-end · weekends and holidays skipped</Typography>}>
        <CloseTimeline monthEnd={period.monthEnd} holidays={state.holidays} asOf={asOf} views={views} onDay={(date) => checklist({ due: date })} />
      </Panel>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Panel
            title="Progress by phase"
            action={
              <Link component={RouterLink} to={paths.checklist}>
                Open checklist
              </Link>
            }
            flush
          >
            <PhaseProgressTable
              phases={scoped ? state.phases.filter((ph) => views.some((v) => v.task.phase === ph.number)) : state.phases}
              views={views}
              onOpen={(phase, overdueOnly) => checklist({ ...(phase === null ? {} : { phase: String(phase) }), ...(overdueOnly ? { overdue: '1' } : {}) })}
            />
          </Panel>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack sx={{ gap: 2 }}>
            <Card component="section">
              <CardHeader title={`Overdue (${overdue.length})`} />
              <CardContent>
                {overdue.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    Nothing is past due.
                  </Typography>
                ) : (
                  <Stack sx={{ gap: 1 }}>
                    {overdue.map(({ v, s }) => (
                      <Box
                        key={s.ref}
                        component="button"
                        type="button"
                        onClick={() => open(v.task.ref)}
                        sx={{ all: 'unset', cursor: 'pointer', borderRadius: 1, p: 1.5, bgcolor: modeColor(surface.orange.subtleHover), '&:hover': { bgcolor: modeColor(surface.orange.default) }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{`${s.ref} ${s.text}`}</Typography>
                        <Typography variant="body2" color="text.secondary">{`${v.task.owner} · due ${formatShort(v.due)}`}</Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>
            <Card component="section">
              <CardHeader
                title={`Blocked hand-offs (${blocked.length})`}
                subheader="Tasks waiting on an overdue task"
                action={
                  <Link component={RouterLink} to={`${paths.checklist}?handoff=ready`} variant="body2">
                    {`${ready.length} ready to start`}
                  </Link>
                }
              />
              <CardContent>
                {blocked.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No task is held up by a late one.
                  </Typography>
                ) : (
                  <Stack sx={{ gap: 1 }}>
                    {blocked.slice(0, DUE_TODAY_SHOWN).map(({ v, late }) => (
                      <Box key={v.task.ref}>
                        <Link component={RouterLink} to={pathTo(paths.task, { ref: v.task.ref })} variant="body2" sx={{ fontWeight: 600 }}>
                          {`${v.task.ref} ${v.task.name}`}
                        </Link>
                        <Typography variant="body2" color="text.secondary">{`Waiting on ${late.length} overdue task${late.length === 1 ? '' : 's'}: ${late.join(', ')}`}</Typography>
                      </Box>
                    ))}
                    {blocked.length > DUE_TODAY_SHOWN && (
                      <Link component={RouterLink} to={`${paths.checklist}?handoff=waiting`} variant="body2">
                        {`+ ${blocked.length - DUE_TODAY_SHOWN} more`}
                      </Link>
                    )}
                  </Stack>
                )}
              </CardContent>
            </Card>
            <Card component="section">
              <CardHeader title={`Due today · ${dayLabel(closeDay)}`} subheader={formatLong(asOf)} />
              <CardContent>
                {dueToday.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No open tasks are due on the as-of date.
                  </Typography>
                ) : (
                  <Stack sx={{ gap: 1.5 }}>
                    {dueToday.slice(0, DUE_TODAY_SHOWN).map((v) => (
                      <Stack key={v.task.ref} direction="row" sx={{ gap: 2, justifyContent: 'space-between' }}>
                        <Link component={RouterLink} to={pathTo(paths.task, { ref: v.task.ref })} variant="body2">
                          {`${v.task.ref} ${v.task.name}`}
                        </Link>
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right', flexShrink: 0 }}>
                          {v.task.owner}
                        </Typography>
                      </Stack>
                    ))}
                    {dueToday.length > DUE_TODAY_SHOWN && (
                      <Link component={RouterLink} to={`${paths.checklist}?due=${asOf}`} variant="body2">
                        {`+ ${dueToday.length - DUE_TODAY_SHOWN} more tasks due today`}
                      </Link>
                    )}
                  </Stack>
                )}
              </CardContent>
            </Card>
          </Stack>
        </Grid>
      </Grid>
    </Screen>
  );
}
