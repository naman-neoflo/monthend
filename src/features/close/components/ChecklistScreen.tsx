import { Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, ToggleButton, ToggleButtonGroup, Typography, useSnackbar } from '@neofloai/atoms';
import { DownloadSimpleIcon, KanbanIcon, MagnifyingGlassIcon, PlusIcon, SparkleIcon, TableIcon } from '@neofloai/atoms/icons';
import { surface } from '@neofloai/atoms/tokens';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { paths } from '@/shared/config/paths';
import { downloadBytes } from '@/shared/lib/download';
import { modeColor } from '@/shared/lib/modeColor';

import { addManagerPoint, buildChecklist, release, setPointStatus } from '../model/actions';
import { bdLabel } from '../model/calendar';
import { accountAmount, accountOf, backupFor, bdNow, countPoints, isOverdue, pointDone, mainReleased, managedTeams, nameOf, periodLabel, preReleased, teamName, visibleTasks } from '../model/close';
import { checklistWorkbook } from '../model/exports';
import type { ChecklistPoint, CloseTask, PointStatus } from '../model/types';
import { useClose } from '../state/useClose';
import { money, POINT_STATUSES, POINT_TAG } from './display';
import { PageIntro } from './PageIntro';
import { ReasonDialog } from './ReasonDialog';
import { StatTile } from './StatTile';

interface Row {
  task: CloseTask;
  point: ChecklistPoint;
}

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
            Adds a point to one account for this month only, assigned to its maker, who is notified. To add it to every future month, use Settings, Accounting rules (needs approval).
          </Typography>
          <Select label="Account" value={taskId} onChange={(e) => setTaskId(String(e.target.value))}>
            {tasks.map((t) => (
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

/**
 * The month's checklist at point level, as in the reference workbook:
 * one row per checklist point with its account, area, owner and status.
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
  const [area, setArea] = useState('all');
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [owner, setOwner] = useState('all');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(50);
  const [adding, setAdding] = useState(false);
  const [na, setNa] = useState<Row | null>(null);
  const tasks = visibleTasks(state, period, user.id);
  const myTeams = managedTeams(state, user.id);
  const canAdd = user.role === 'Controller' || myTeams.length > 0;
  const isController = user.role === 'Controller';
  const backups = backupFor(state, user.id);
  const rows: Row[] = tasks.flatMap((t) => t.points.map((p) => ({ task: t, point: p })));
  const areas = [...new Set(rows.map((r) => r.task.area))].toSorted();
  const owners = [...new Set(rows.map((r) => r.task.makerId))].toSorted((a, b) => nameOf(state, a).localeCompare(nameOf(state, b)));
  const needle = q.trim().toLowerCase();
  const bd = bdNow(state, period);
  const linkedTeam = state.teams.find((x) => x.id === team)?.name;
  const linked = [linkedTeam && `Team: ${linkedTeam}`, late && 'Overdue only', keyOnly && 'Key controls only'].filter(Boolean).join(' · ');
  const clearLinked = () => setParams({});
  const filtered = rows.filter((r) => (!team || r.task.team === team) && (!late || (isOverdue(r.task, bd) && !pointDone(r.point))) && (!keyOnly || r.task.keyControl) && (area === 'all' || r.task.area === area) && (status === 'all' || r.point.status === status) && (owner === 'all' || r.task.makerId === owner) && (!needle || `${r.task.account} ${accountOf(state, r.task.account)?.name ?? ''} ${r.point.text} ${r.task.title}`.toLowerCase().includes(needle)));
  // Tiles count what the linked filter (team, overdue, key controls) scopes to.
  const c = countPoints(rows.filter((r) => (!team || r.task.team === team) && (!late || (isOverdue(r.task, bd) && !pointDone(r.point))) && (!keyOnly || r.task.keyControl)).map((r) => r.point));
  const pending = period.suggestions.filter((s) => s.decision === 'Pending').length;
  const canEdit = (t: CloseTask) => (t.makerId === user.id || backups.includes(t.makerId)) && period.status !== 'Locked' && (t.review === 'Open' || t.review === 'Sent back' || t.review === 'Reopened');
  const change = (r: Row, s: PointStatus) => {
    if (s === 'Not applicable') {
      setNa(r);
      return;
    }
    const res = run((st, u) => setPointStatus(st, u, r.task.id, r.point.id, s));
    if (res.ok) success(`Point ${r.point.slNo} on ${r.task.account} marked ${s}.`);
    else error(res.error);
  };
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
  };

  const notReleased = !mainReleased(period);
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title="Checklist"
        subtitle={`${periodLabel(period)} · ${tasks.length} accounts · ${rows.length} checklist points · maker and checker on every account`}
        actions={
          <>
            <Button variant="secondary" appearance="outline" startIcon={<DownloadSimpleIcon />} onClick={() => downloadBytes(`Checklist-${period.monthEnd.slice(0, 7)}.xlsx`, checklistWorkbook(state, period, filtered.length === rows.length ? tasks : tasks.filter((t) => filtered.some((r) => r.task.id === t.id))), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}>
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
        <Alert severity="warning" title={`${pending} suggested points wait for a manager decision`} action={<Button size="sm" onClick={() => void navigate(paths.suggestions)}>Review suggestions</Button>}>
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
            <Button size="sm" variant="secondary" appearance="text" onClick={clearLinked}>
              Show all
            </Button>
          }
        >
          {`Showing ${linked}.`}
        </Alert>
      )}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-end' } }}>
        <ToggleButtonGroup appearance="segmented" exclusive value={view} onChange={(_, v: unknown) => (v === 'table' || v === 'board' ? setView(v) : undefined)} aria-label="View">
          <ToggleButton value="table" aria-label="Table">
            <TableIcon />
          </ToggleButton>
          <ToggleButton value="board" aria-label="Board">
            <KanbanIcon />
          </ToggleButton>
        </ToggleButtonGroup>
        <TextField placeholder="Search account or point" value={q} onChange={(e) => setQ(e.target.value)} startAdornment={<MagnifyingGlassIcon />} sx={{ minWidth: 240 }} />
        <Select label="Area" value={area} onChange={(e) => setArea(String(e.target.value))} sx={{ minWidth: 180 }}>
          <MenuItem value="all">All areas</MenuItem>
          {areas.map((a) => (
            <MenuItem key={a} value={a}>
              {a}
            </MenuItem>
          ))}
        </Select>
        <Select label="Status" value={status} onChange={(e) => setStatus(String(e.target.value))} sx={{ minWidth: 160 }}>
          <MenuItem value="all">All statuses</MenuItem>
          {POINT_STATUSES.map((s) => (
            <MenuItem key={s} value={s}>
              {s}
            </MenuItem>
          ))}
        </Select>
        <Select label="Owner" value={owner} onChange={(e) => setOwner(String(e.target.value))} sx={{ minWidth: 180 }}>
          <MenuItem value="all">All owners</MenuItem>
          {owners.map((o) => (
            <MenuItem key={o} value={o}>
              {nameOf(state, o)}
            </MenuItem>
          ))}
        </Select>
      </Stack>
      {tasks.length === 0 && <Alert severity="info">{user.role === 'ERP / IT' || user.role === 'External' ? 'The checklist is not shared with your role.' : 'No checklist points are visible to you this month yet.'}</Alert>}
      {view === 'table' && tasks.length > 0 && (
        <Card>
          <TableContainer>
            <Table aria-label="Checklist points">
              <TableHead>
                <TableRow>
                  <TableCell>SL</TableCell>
                  <TableCell>Account</TableCell>
                  <TableCell>Area</TableCell>
                  <TableCell>Checklist point</TableCell>
                  <TableCell>Owner</TableCell>
                  <TableCell>Due</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.slice(0, shown).map((r, i) => {
                  const acc = accountOf(state, r.task.account);
                  const amt = accountAmount(state, period, acc);
                  return (
                    <TableRow key={r.point.id} hover>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {r.task.account}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {acc?.name}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell secondary>{r.task.area}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Typography
                            variant="body2"
                            component="button"
                            onClick={() => void navigate(`${paths.myTasks}?task=${r.task.id}`)}
                            sx={{ all: 'unset', cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                          >
                            {r.point.text}
                          </Typography>
                          {r.task.source === 'Suggested' && <Tag size="sm" variant="purple" icon={<SparkleIcon />} label="Suggested" />}
                        </Stack>
                      </TableCell>
                      <TableCell secondary>{nameOf(state, r.task.makerId)}</TableCell>
                      <TableCell>{bdLabel(r.task.dueBd)}</TableCell>
                      <TableCell align="right">{amt === undefined ? '—' : money(amt)}</TableCell>
                      <TableCell sx={{ minWidth: 170 }}>
                        {canEdit(r.task) ? (
                          <Select aria-label={`Status of ${r.task.account} point ${r.point.slNo}`} value={r.point.status} onChange={(e) => change(r, POINT_STATUSES.find((x) => x === e.target.value) ?? r.point.status)}>
                            {POINT_STATUSES.map((s) => (
                              <MenuItem key={s} value={s}>
                                {s}
                              </MenuItem>
                            ))}
                          </Select>
                        ) : (
                          <Tag size="sm" variant={POINT_TAG[r.point.status]} label={r.point.status} />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack direction="row" spacing={2} sx={{ p: 2, alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">{`Showing ${Math.min(shown, filtered.length)} of ${filtered.length} points`}</Typography>
            {filtered.length > shown && (
              <Button size="sm" variant="secondary" appearance="outline" onClick={() => setShown((n) => n + 100)}>
                Show more
              </Button>
            )}
          </Stack>
        </Card>
      )}
      {view === 'board' && tasks.length > 0 && (
        <Grid container spacing={2}>
          {POINT_STATUSES.map((s) => {
            const col = filtered.filter((r) => r.point.status === s);
            return (
              <Grid key={s} size={{ xs: 12, md: 3 }}>
                <Stack spacing={1.5} sx={{ p: 1.5, borderRadius: 2, bgcolor: modeColor(surface.layers.card2), height: '100%' }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="h6">{s}</Typography>
                    <Tag size="sm" variant={POINT_TAG[s]} label={String(col.length)} />
                  </Stack>
                  {col.slice(0, 30).map((r) => (
                    <Card key={r.point.id} sx={{ cursor: 'pointer' }} onClick={() => void navigate(`${paths.myTasks}?task=${r.task.id}`)}>
                      <CardContent>
                        <Typography variant="caption" color="text.secondary">{`${r.task.account} · ${teamName(state, r.task.team)} · ${bdLabel(r.task.dueBd)}`}</Typography>
                        <Typography variant="body2">{r.point.text}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {nameOf(state, r.task.makerId)}
                        </Typography>
                      </CardContent>
                    </Card>
                  ))}
                  {col.length > 30 && <Typography variant="caption" color="text.secondary">{`and ${col.length - 30} more; filter to narrow down`}</Typography>}
                </Stack>
              </Grid>
            );
          })}
        </Grid>
      )}
      <AddPointDialog open={adding} onClose={() => setAdding(false)} tasks={user.role === 'Controller' ? tasks : tasks.filter((t) => myTeams.includes(t.team))} />
      <ReasonDialog
        open={na !== null}
        title="Mark as Not applicable"
        help="A reason is required; the checker approves it before the point counts as done."
        label="Why does this point not apply this month?"
        confirm="Mark Not applicable"
        onClose={() => setNa(null)}
        onConfirm={(reason) => {
          if (!na) return false;
          const r = run((s, u) => setPointStatus(s, u, na.task.id, na.point.id, 'Not applicable', reason));
          if (r.ok) success('Marked Not applicable and sent for approval.');
          else error(r.error);
          return r.ok;
        }}
      />
    </Stack>
  );
}
