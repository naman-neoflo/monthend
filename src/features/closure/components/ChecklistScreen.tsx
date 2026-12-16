import {
  Box,
  Button,
  Card,
  Collapse,
  Grid,
  IconButton,
  LinearProgress,
  Link,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tag,
  TextField,
  ToggleButton,
  Typography,
  useSnackbar,
} from '@neofloai/atoms';
import { CaretDownIcon, CaretRightIcon, MagnifyingGlassIcon } from '@neofloai/atoms/icons';
import { Fragment, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';

import { pathTo, paths } from '@/shared/config/paths';
import { dayLabel, formatMonthYear, formatShort } from '@/shared/lib/workday';

import { HANDOFF_LABEL } from '../model/handoff';
import type { HandoffState } from '../model/handoff';
import { isController } from '../model/people';
import { TASK_STATUS_LABEL, myTasks, pctLabel, tally } from '../model/status';
import type { TaskStatus, TaskView } from '../model/status';
import { useClosure } from '../state/useClosure';
import { exportWorkbook } from './exportFiles';
import { HandoffTag } from './HandoffTag';
import { Screen } from './Screen';
import { StepsTable } from './StepsTable';
import { TaskStatusTag } from './TaskStatusTag';
import { TaskTemplateDialog } from './TaskTemplateDialog';
import { TONE_SX } from './tones';

const ALL = 'all';
const STATUS_FILTERS: TaskStatus[] = ['not_started', 'in_progress', 'complete'];
const HANDOFF_FILTERS: HandoffState[] = ['waiting', 'ready', 'started_early', 'in_progress', 'done'];

function matches(v: TaskView, q: string): boolean {
  if (!q) return true;
  const t = q.toLowerCase();
  return [v.task.ref, v.task.name, v.task.gaap, v.task.area, ...v.steps.flatMap((s) => [s.ref, s.text])].some((x) => x.toLowerCase().includes(t));
}

function flip<T>(set: ReadonlySet<T>, key: T): ReadonlySet<T> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Screen 2: every task by phase, with filters, and each task's steps inline. */
export function ChecklistScreen() {
  const { state, period, views, totals, asOf, user, today } = useClosure();
  const { success } = useSnackbar();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [phase, setPhase] = useState(() => params.get('phase') ?? ALL);
  const [area, setArea] = useState(ALL);
  const [owner, setOwner] = useState(ALL);
  const [status, setStatus] = useState(() => params.get('status') ?? ALL);
  const [handoff, setHandoff] = useState(() => params.get('handoff') ?? ALL);
  const [adding, setAdding] = useState(false);
  const overdueOnly = params.get('overdue') === '1';
  const mineOnly = params.get('mine') === '1';
  const due = params.get('due');
  const firstLate = views.find((v) => v.overdue)?.task.ref;
  const [openTasks, setOpenTasks] = useState<ReadonlySet<string>>(new Set(firstLate ? [firstLate] : []));
  const [openPhases, setOpenPhases] = useState<ReadonlySet<number>>(() => {
    const first = state.phases.find((ph) => tally(views.filter((v) => v.task.phase === ph.number)).pct < 1);
    return new Set(first ? [first.number] : []);
  });

  const toggleParam = (key: string, on: boolean) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (on) next.set(key, '1');
      else next.delete(key);
      return next;
    });
  const mine = new Set(user ? myTasks(views, user.id, asOf).map((v) => v.task.ref) : []);
  const filtered = views.filter(
    (v) =>
      matches(v, q.trim()) &&
      (phase === ALL || String(v.task.phase) === phase) &&
      (area === ALL || v.task.area === area) &&
      (owner === ALL || v.task.ownerId === owner || v.task.backupId === owner) &&
      (status === ALL || v.status === status) &&
      (handoff === ALL || v.handoff.state === handoff) &&
      (!overdueOnly || v.overdue) &&
      (!mineOnly || mine.has(v.task.ref)) &&
      (!due || v.due === due),
  );
  const filtering = filtered.length !== views.length;
  const areas = [...new Set(views.map((v) => v.task.area))].toSorted();
  const people = state.users.filter((u) => views.some((v) => v.task.ownerId === u.id || v.task.backupId === u.id));
  const clear = () => {
    setQ('');
    setPhase(ALL);
    setArea(ALL);
    setOwner(ALL);
    setStatus(ALL);
    setHandoff(ALL);
    setParams(new URLSearchParams());
  };

  return (
    <Screen
      showScope
      eyebrow={`${formatMonthYear(period.monthEnd)} close · ${state.phases.length} phases · ${totals.tasks} tasks · ${totals.steps} process steps`}
      title="Close checklist"
      actions={
        <>
          <Button variant="secondary" appearance="outline" onClick={() => success(`${exportWorkbook(state, period, today)} downloaded.`)}>
            Export to Excel
          </Button>
          {isController(user) && (
            <Button variant="secondary" appearance="outline" onClick={() => void navigate(paths.template)}>
              Edit template
            </Button>
          )}
          <Button disabled={!isController(user)} onClick={() => setAdding(true)}>
            + Add task
          </Button>
        </>
      }
    >
      <Card component="section">
        <Grid container spacing={2} sx={{ p: 2, alignItems: 'flex-end' }}>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField label="Search" placeholder="Task, step, ref or ASC topic" value={q} onChange={(e) => setQ(e.target.value)} startAdornment={<MagnifyingGlassIcon />} fullWidth />
          </Grid>
          <Grid size={{ xs: 6, md: 'grow' }}>
            <Select label="Phase" value={phase} onChange={(e) => setPhase(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>All phases</MenuItem>
              {state.phases.map((p) => (
                <MenuItem key={p.number} value={String(p.number)}>{`${p.number}. ${p.name}`}</MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 6, md: 'grow' }}>
            <Select label="Area" value={area} onChange={(e) => setArea(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>All areas</MenuItem>
              {areas.map((a) => (
                <MenuItem key={a} value={a}>
                  {a}
                </MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 6, md: 'grow' }}>
            <Select label="Owner" value={owner} onChange={(e) => setOwner(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>All owners</MenuItem>
              {people.map((u) => (
                <MenuItem key={u.id} value={u.id}>{`${u.name} · ${u.title}`}</MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 6, md: 'grow' }}>
            <Select label="Status" value={status} onChange={(e) => setStatus(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>Any status</MenuItem>
              {STATUS_FILTERS.map((s) => (
                <MenuItem key={s} value={s}>
                  {TASK_STATUS_LABEL[s]}
                </MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 6, md: 'grow' }}>
            <Select label="Hand-off" value={handoff} onChange={(e) => setHandoff(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>Any hand-off</MenuItem>
              {HANDOFF_FILTERS.map((h) => (
                <MenuItem key={h} value={h}>{`${HANDOFF_LABEL[h]} · ${views.filter((v) => v.handoff.state === h).length}`}</MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 12, md: 'auto' }}>
            <Stack direction="row" sx={{ gap: 1 }}>
              <ToggleButton value="overdue" selected={overdueOnly} onChange={() => toggleParam('overdue', !overdueOnly)}>
                {`Overdue · ${totals.overdue}`}
              </ToggleButton>
              <ToggleButton value="mine" selected={mineOnly} onChange={() => toggleParam('mine', !mineOnly)}>
                {`My tasks · ${mine.size}`}
              </ToggleButton>
            </Stack>
          </Grid>
        </Grid>
        {(filtering || due) && (
          <Stack direction="row" sx={{ px: 2, pb: 2, gap: 1, alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {`${filtered.length} of ${views.length} tasks${due ? ` · due ${formatShort(due)}` : ''}`}
            </Typography>
            <Button size="sm" variant="secondary" appearance="text" onClick={clear}>
              Clear filters
            </Button>
          </Stack>
        )}
      </Card>

      {state.phases.map((ph) => {
        const all = views.filter((v) => v.task.phase === ph.number);
        const rows = filtered.filter((v) => v.task.phase === ph.number);
        if (all.length === 0 || (filtering && rows.length === 0)) return null;
        const t = tally(all);
        const phaseStatus: TaskStatus = t.pct >= 1 ? 'complete' : t.complete + t.inProgress + t.na === 0 ? 'not_started' : 'in_progress';
        const open = filtering || openPhases.has(ph.number);
        return (
          <Card key={ph.number} component="section">
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              sx={{ px: 2, py: 1.5, gap: { xs: 1, md: 2 }, alignItems: { md: 'center' }, cursor: 'pointer' }}
              onClick={() => setOpenPhases((s) => flip(s, ph.number))}
            >
              <Stack direction="row" sx={{ flex: 1, gap: 1, alignItems: 'center' }}>
                <IconButton size="sm" variant="secondary" appearance="text" aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${ph.name}`}>
                  {open ? <CaretDownIcon /> : <CaretRightIcon />}
                </IconButton>
                <Typography variant="h5" component="h2">{`${ph.number}. ${ph.name}`}</Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary">{`${ph.timing} · due ${formatShort(t.due)}`}</Typography>
              <Typography variant="body2" color="text.secondary">{`${t.complete + t.na} of ${t.steps} steps · ${t.tasks} tasks`}</Typography>
              <Stack direction="row" sx={{ gap: 1, alignItems: 'center', width: 140 }}>
                <Box sx={{ flex: 1 }}>
                  <LinearProgress variant="determinate" value={t.pct * 100} color={t.pct >= 1 ? 'success' : 'primary'} />
                </Box>
                <Typography variant="body2">{pctLabel(t.pct)}</Typography>
              </Stack>
              {t.overdue > 0 && <Tag size="sm" variant="orange" label={`${t.overdue} overdue`} />}
              <TaskStatusTag status={phaseStatus} />
            </Stack>
            <Collapse in={open}>
              <TableContainer>
                <Table size="sm">
                  <TableHead>
                    <TableRow>
                      <TableCell>Ref</TableCell>
                      <TableCell sx={{ width: '30%' }}>Task</TableCell>
                      <TableCell>Area</TableCell>
                      <TableCell>US GAAP</TableCell>
                      <TableCell>Owner</TableCell>
                      <TableCell>Day</TableCell>
                      <TableCell>Due</TableCell>
                      <TableCell align="right">Steps</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Hand-off</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(filtering ? rows : all).map((v) => {
                      const expanded = openTasks.has(v.task.ref);
                      return (
                        <Fragment key={v.task.ref}>
                          <TableRow hover selected={expanded}>
                            <TableCell>{v.task.ref}</TableCell>
                            <TableCell sx={{ whiteSpace: 'normal' }}>
                              <Stack direction="row" sx={{ gap: 0.5, alignItems: 'center' }}>
                                <IconButton
                                  size="sm"
                                  variant="secondary"
                                  appearance="text"
                                  aria-expanded={expanded}
                                  aria-label={`${expanded ? 'Hide' : 'Show'} steps of ${v.task.ref}`}
                                  onClick={() => setOpenTasks((s) => flip(s, v.task.ref))}
                                >
                                  {expanded ? <CaretDownIcon /> : <CaretRightIcon />}
                                </IconButton>
                                <Link component={RouterLink} to={pathTo(paths.task, { ref: v.task.ref })} sx={{ fontWeight: 600 }}>
                                  {v.task.name}
                                </Link>
                              </Stack>
                            </TableCell>
                            <TableCell>{v.task.area}</TableCell>
                            <TableCell>{v.task.gaap || '—'}</TableCell>
                            <TableCell>{v.task.owner}</TableCell>
                            <TableCell>{dayLabel(v.task.closeDay)}</TableCell>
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
                          {expanded && (
                            <TableRow>
                              <TableCell colSpan={10} sx={{ py: 1.5 }}>
                                <Card>
                                  <StepsTable view={v} />
                                </Card>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Collapse>
          </Card>
        );
      })}
      {filtered.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          No task matches these filters.
        </Typography>
      )}
      {adding && <TaskTemplateDialog open={adding} onClose={() => setAdding(false)} />}
    </Screen>
  );
}
