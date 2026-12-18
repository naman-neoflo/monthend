import { Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, LinearProgress, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, ToggleButton, ToggleButtonGroup, Typography, useSnackbar } from '@neofloai/atoms';
import { ArrowLeftIcon, CaretDownIcon, CaretRightIcon, DownloadSimpleIcon, KanbanIcon, MagnifyingGlassIcon, PlusIcon, SparkleIcon, TableIcon, UsersThreeIcon } from '@neofloai/atoms/icons';
import { surface } from '@neofloai/atoms/tokens';
import { Fragment, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { paths } from '@/shared/config/paths';
import { downloadBytes } from '@/shared/lib/download';
import { modeColor } from '@/shared/lib/modeColor';

import { taskLink } from '../model/access';
import { addManagerPoint, buildChecklist, release } from '../model/actions';
import { bdLabel } from '../model/calendar';
import { accountAmount, accountOf, awaitingSecond, bdNow, countPoints, headLabel, isOverdue, mainReleased, managedTeams, nameOf, periodLabel, pointDone, preReleased, suggestionText, teamArea, visibleTasks } from '../model/close';
import { checklistWorkbook } from '../model/exports';
import type { CloseTask } from '../model/types';
import { useClose } from '../state/useClose';
import { clickSx, money, POINT_STATUSES, REVIEW_TAG } from './display';
import { PageIntro } from './PageIntro';
import { StatTile } from './StatTile';
import { TaskChat } from './TaskChat';
import { TaskPanel } from './TaskPanel';

function AddPointDialog({ open, onClose, tasks }: { open: boolean; onClose: () => void; tasks: CloseTask[] }) {
  const { run } = useClose();
  const { success, error } = useSnackbar();
  const [taskId, setTaskId] = useState('');
  const [text, setText] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Add a checklist point</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Adds a point to one open head for this month only, assigned to its maker, who is notified. Submitted and approved heads are not listed; the Controller adds to those from the head itself, which reopens it. To add it to every future month, use Settings, Accounting rules (needs approval).
          </Typography>
          <Select label="Account" value={taskId} onChange={(e) => setTaskId(String(e.target.value))}>
            {tasks.filter((t) => t.review !== 'Submitted for review' && t.review !== 'Approved' && t.review !== 'Locked').map((t) => (
              <MenuItem key={t.id} value={t.id}>{`${t.account} · ${t.title}`}</MenuItem>
            ))}
          </Select>
          <TextField label="Checklist point" value={text} onChange={(e) => setText(e.target.value)} multiline minRows={2} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (!taskId) {
              error('Choose the account the point belongs to.');
              return;
            }
            const r = run((s, u) => addManagerPoint(s, u, taskId, text));
            if (r.ok) {
              success(r.info ?? 'Point added and the maker notified.');
              setText('');
              onClose();
            } else error(r.error);
          }}
        >
          Add point
        </Button>
      </DialogActions>
    </Dialog>
  );
}

type Lane = 'With maker' | 'With checker' | 'Second sign-off' | 'Approved';
const LANES: readonly Lane[] = ['With maker', 'With checker', 'Second sign-off', 'Approved'];

function laneOf(t: CloseTask): Lane {
  if (awaitingSecond(t)) return 'Second sign-off';
  if (t.review === 'Submitted for review') return 'With checker';
  if (t.review === 'Approved' || t.review === 'Locked') return 'Approved';
  return 'With maker';
}

/**
 * The month's checklist by head (C-08): one row per account task with its
 * points done, maker and checker; a row opens to its points, evidence,
 * actions and team chat. Links from every screen land here with
 * `?task=<id>`, opened and scrolled into view (C-01).
 */
export function ChecklistScreen() {
  const { state, period, user, run } = useClose();
  const navigate = useNavigate();
  const { success, error } = useSnackbar();
  const [view, setView] = useState<'table' | 'board'>('table');
  const [params, setParams] = useSearchParams();
  const team = params.get('team') ?? '';
  const late = params.get('due') === 'overdue';
  const keyOnly = params.get('kc') === '1';
  const target = params.get('task') ?? '';
  const fromMyTasks = params.get('from') === 'my-tasks';
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [owner, setOwner] = useState('all');
  const [teamFilter, setTeamFilter] = useState(false);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(60);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(target ? [target] : []));
  const [opened, setOpened] = useState(target);
  if (target && target !== opened) {
    setOpened(target);
    setOpen((o) => new Set([...o, target]));
  }
  useEffect(() => {
    if (target) document.getElementById(`head-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [target]);

  const tasks = visibleTasks(state, period, user.id);
  const myTeams = managedTeams(state, user.id);
  const canAdd = user.role === 'Controller' || state.teams.some((t) => t.managerId === user.id);
  const checksTeams = user.role === 'Senior accountant' || myTeams.length > 0;
  const isController = user.role === 'Controller';
  const owners = [...new Set(tasks.map((t) => t.makerId))].toSorted((a, b) => nameOf(state, a).localeCompare(nameOf(state, b)));
  const needle = q.trim().toLowerCase();
  const bd = bdNow(state, period);
  const linkedTeam = state.teams.find((x) => x.id === team)?.name;
  const linked = [linkedTeam && `Team: ${linkedTeam}`, late && 'Overdue only', keyOnly && 'Key controls only'].filter(Boolean).join(' · ');
  const scoped = tasks.filter((t) => (!team || t.team === team) && (!late || isOverdue(t, bd)) && (!keyOnly || t.keyControl));
  const heads = scoped.filter(
    (t) =>
      (target === t.id || status === 'all' || t.points.some((p) => p.status === status)) &&
      (owner === 'all' || t.makerId === owner) &&
      (!teamFilter || t.checkerId === user.id || myTeams.includes(t.team)) &&
      (!needle || `${t.account} ${accountOf(state, t.account)?.name ?? ''} ${t.title} ${t.points.map((p) => p.text).join(' ')}`.toLowerCase().includes(needle)),
  );
  const c = countPoints(scoped.flatMap((t) => t.points));
  const pendingList = period.suggestions.filter((x) => x.decision === 'Pending');
  const pending = pendingList.length;
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
  };
  const toggle = (id: string) => setOpen((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])));
  const notReleased = !mainReleased(period);
  const pointCount = tasks.reduce((n, t) => n + t.points.length, 0);

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      {fromMyTasks && (
        <Box>
          <Button size="sm" variant="secondary" appearance="text" startIcon={<ArrowLeftIcon />} onClick={() => void navigate(paths.myTasks)}>
            Back to My tasks
          </Button>
        </Box>
      )}
      <PageIntro
        title="Checklist"
        subtitle={`${periodLabel(period)} · ${tasks.length} heads · ${pointCount} checklist points · maker and checker on every head`}
        actions={
          <>
            <Button variant="secondary" appearance="outline" startIcon={<DownloadSimpleIcon />} onClick={() => downloadBytes(`Checklist-${period.monthEnd.slice(0, 7)}.xlsx`, checklistWorkbook(state, period, heads), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}>
              Export
            </Button>
            {canAdd && tasks.length > 0 && (
              <Button startIcon={<PlusIcon />} onClick={() => setAdding(true)}>
                Add checklist point
              </Button>
            )}
          </>
        }
      />
      {pending > 0 && (
        <Alert severity="warning" title={`${suggestionText(pendingList)} wait for a manager decision`} action={<Button size="sm" onClick={() => void navigate(paths.suggestions)}>Review suggestions</Button>}>
          Nothing is assigned until a manager accepts it. The Controller releases the checklist once every suggestion is decided.
        </Alert>
      )}
      {notReleased && isController && (
        <Card>
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h6">{`${periodLabel(period)} checklist is not released yet`}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {period.tasks.length === 0 ? 'Build it from the template. Once the trial balance is in, the checks propose extra points.' : preReleased(period) ? 'Pre-close tasks are out. Release the full checklist once the suggestions are decided.' : 'Release pre-close tasks now, or the full checklist once the suggestions are decided.'}
                </Typography>
              </Box>
              <Button variant="secondary" appearance="outline" onClick={() => act((s, u) => buildChecklist(s, u, period.id), 'Checklist built.')}>
                {period.tasks.length === 0 ? 'Build checklist' : 'Rebuild with latest TB'}
              </Button>
              {!preReleased(period) && period.tasks.length > 0 && (
                <Button variant="secondary" appearance="outline" onClick={() => act((s, u) => release(s, u, period.id, 'pre'), 'Pre-close tasks released.')}>
                  Release pre-close
                </Button>
              )}
              {period.tasks.length > 0 && <Button onClick={() => act((s, u) => release(s, u, period.id, 'main'), 'Checklist released. Everyone was notified once.')}>Release checklist</Button>}
            </Stack>
          </CardContent>
        </Card>
      )}
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatTile label="Total points" value={c.total} onClick={() => setStatus('all')} />
        </Grid>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatTile label="Completed" value={c.completed} tone="success" onClick={() => setStatus('Completed')} />
        </Grid>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatTile label="In process" value={c.inProcess} tone="info" onClick={() => setStatus('In process')} />
        </Grid>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatTile label="Not started" value={c.notStarted} onClick={() => setStatus('Not started')} />
        </Grid>
        <Grid size={{ xs: 12, md: 2.4 }}>
          <StatTile label="Not applicable" value={c.na} onClick={() => setStatus('Not applicable')} />
        </Grid>
      </Grid>
      {linked && (
        <Alert
          severity="info"
          action={
            <Button size="sm" variant="secondary" appearance="text" onClick={() => setParams({})}>
              Show all
            </Button>
          }
        >
          {`Showing ${linked}.`}
        </Alert>
      )}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-end' }, flexWrap: 'wrap' }}>
        <ToggleButtonGroup appearance="segmented" exclusive value={view} onChange={(_, v: unknown) => (v === 'table' || v === 'board' ? setView(v) : undefined)} aria-label="View">
          <ToggleButton value="table" aria-label="Table">
            <TableIcon />
          </ToggleButton>
          <ToggleButton value="board" aria-label="Board">
            <KanbanIcon />
          </ToggleButton>
        </ToggleButtonGroup>
        <TextField placeholder="Search account, head or point" value={q} onChange={(e) => setQ(e.target.value)} startAdornment={<MagnifyingGlassIcon />} sx={{ minWidth: 240 }} />
        <Select label="Has points" value={status} onChange={(e) => setStatus(String(e.target.value))} sx={{ minWidth: 160 }}>
          <MenuItem value="all">Any status</MenuItem>
          {POINT_STATUSES.map((x) => (
            <MenuItem key={x} value={x}>
              {x}
            </MenuItem>
          ))}
        </Select>
        <Select label="Maker" value={owner} onChange={(e) => setOwner(String(e.target.value))} sx={{ minWidth: 180 }}>
          <MenuItem value="all">All makers</MenuItem>
          {owners.map((o) => (
            <MenuItem key={o} value={o}>
              {nameOf(state, o)}
            </MenuItem>
          ))}
        </Select>
        {checksTeams && (
          <Button variant={teamFilter ? 'primary' : 'secondary'} appearance={teamFilter ? 'contained' : 'outline'} startIcon={<UsersThreeIcon />} onClick={() => setTeamFilter((x) => !x)}>
            My team
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        {view === 'table' && (
          <Stack direction="row" spacing={1}>
            <Button size="sm" variant="secondary" appearance="text" onClick={() => setOpen(new Set(heads.slice(0, shown).map((t) => t.id)))}>
              Expand all
            </Button>
            <Button size="sm" variant="secondary" appearance="text" onClick={() => setOpen(new Set())}>
              Collapse all
            </Button>
          </Stack>
        )}
      </Stack>
      {target && !tasks.some((t) => t.id === target) && <Alert severity="warning">You don&apos;t have access to this item.</Alert>}
      {tasks.length === 0 && <Alert severity="info">{user.role === 'ERP / IT' || user.role === 'External' ? 'The checklist is not shared with your role.' : 'No checklist heads are visible to you this month yet.'}</Alert>}
      {view === 'table' && tasks.length > 0 && (
        <Card>
          <TableContainer>
            <Table size="sm" aria-label="Checklist heads">
              <TableHead>
                <TableRow>
                  <TableCell>SL</TableCell>
                  <TableCell>Account and head</TableCell>
                  <TableCell>Team</TableCell>
                  <TableCell>Maker / checker</TableCell>
                  <TableCell>Due</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>Points done</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {heads.slice(0, shown).map((t, i) => {
                  const k = countPoints(t.points);
                  const amt = accountAmount(state, period, accountOf(state, t.account));
                  const expanded = open.has(t.id);
                  const overdue = isOverdue(t, bd);
                  return (
                    <Fragment key={t.id}>
                      <TableRow id={`head-${t.id}`} hover selected={t.id === target} sx={Object.assign({ scrollMarginTop: 80 }, clickSx(() => toggle(t.id)))} onClick={() => toggle(t.id)}>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                            <IconButton size="sm" variant="secondary" appearance="text" aria-label={expanded ? `Collapse ${t.title}` : `Expand ${t.title}`} aria-expanded={expanded}>
                              {expanded ? <CaretDownIcon /> : <CaretRightIcon />}
                            </IconButton>
                            <Typography variant="body2">{i + 1}</Typography>
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'normal', minWidth: 200 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {headLabel(state, t)}
                          </Typography>
                          <Stack direction="row" spacing={0.5} sx={{ mt: 0.25, flexWrap: 'wrap' }}>
                            {t.source === 'Suggested' && <Tag size="sm" variant="purple" icon={<SparkleIcon />} label="Suggested" />}
                            {t.keyControl && <Tag size="sm" variant="orange" label="Key control" />}
                          </Stack>
                        </TableCell>
                        <TableCell secondary sx={{ whiteSpace: 'normal' }}>{teamArea(state, t)}</TableCell>
                        <TableCell secondary sx={{ whiteSpace: 'normal' }}>{`${nameOf(state, t.makerId)} / ${nameOf(state, t.checkerId)}`}</TableCell>
                        <TableCell sx={overdue ? { color: 'error.main' } : undefined}>{bdLabel(t.dueBd)}</TableCell>
                        <TableCell align="right">{amt === undefined ? '—' : money(amt)}</TableCell>
                        <TableCell sx={{ minWidth: 130 }}>
                          <Typography variant="caption">{`${k.done} of ${k.total}`}</Typography>
                          <LinearProgress variant="determinate" value={k.total ? (k.done / k.total) * 100 : 0} color={k.done === k.total ? 'success' : overdue ? 'error' : 'primary'} />
                        </TableCell>
                        <TableCell>
                          <Tag size="sm" variant={REVIEW_TAG[t.review]} label={awaitingSecond(t) ? 'Second sign-off' : t.review} />
                        </TableCell>
                      </TableRow>
                      {expanded && (
                        <TableRow>
                          <TableCell colSpan={8} sx={{ bgcolor: modeColor(surface.layers.card2), whiteSpace: 'normal' }}>
                            <Grid container spacing={2} sx={{ py: 1 }}>
                              <Grid size={{ xs: 12, lg: 8 }}>
                                <TaskPanel task={t} />
                              </Grid>
                              <Grid size={{ xs: 12, lg: 4 }}>
                                <TaskChat task={t} />
                              </Grid>
                            </Grid>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
                {heads.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Typography variant="body2" color="text.secondary">
                        No heads match these filters.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack direction="row" spacing={2} sx={{ p: 2, alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">{`Showing ${Math.min(shown, heads.length)} of ${heads.length} heads · ${heads.reduce((n, t) => n + t.points.filter(pointDone).length, 0)} of ${heads.reduce((n, t) => n + t.points.length, 0)} points done`}</Typography>
            {heads.length > shown && (
              <Button size="sm" variant="secondary" appearance="outline" onClick={() => setShown((n) => n + 60)}>
                Show more
              </Button>
            )}
          </Stack>
        </Card>
      )}
      {view === 'board' && tasks.length > 0 && (
        <Grid container spacing={2}>
          {LANES.map((lane) => {
            const col = heads.filter((t) => laneOf(t) === lane);
            return (
              <Grid key={lane} size={{ xs: 12, md: 3 }}>
                <Stack spacing={1.5} sx={{ p: 1.5, borderRadius: 2, bgcolor: modeColor(surface.layers.card2), height: '100%' }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="h6">{lane}</Typography>
                    <Tag size="sm" variant="secondary" label={String(col.length)} />
                  </Stack>
                  {col.slice(0, 30).map((t) => {
                    const k = countPoints(t.points);
                    return (
                      <Card key={t.id} sx={clickSx(() => void navigate(taskLink(t.id)))} onClick={() => void navigate(taskLink(t.id))}>
                        <CardContent>
                          <Typography variant="caption" color="text.secondary">{`${teamArea(state, t)} · ${bdLabel(t.dueBd)}`}</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {headLabel(state, t)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">{`${nameOf(state, t.makerId)} · ${k.done} of ${k.total} points done`}</Typography>
                        </CardContent>
                      </Card>
                    );
                  })}
                  {col.length > 30 && <Typography variant="caption" color="text.secondary">{`and ${col.length - 30} more; filter to narrow down`}</Typography>}
                </Stack>
              </Grid>
            );
          })}
        </Grid>
      )}
      <AddPointDialog open={adding} onClose={() => setAdding(false)} tasks={user.role === 'Controller' ? tasks : tasks.filter((t) => state.teams.some((x) => x.id === t.team && x.managerId === user.id))} />
    </Stack>
  );
}
