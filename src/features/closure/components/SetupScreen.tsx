import { Alert, Box, Button, Card, CardHeader, Checkbox, Grid, IconButton, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Typography } from '@neofloai/atoms';
import { PencilSimpleIcon, TrashIcon } from '@neofloai/atoms/icons';
import { surface } from '@neofloai/atoms/tokens';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';
import { modeColor } from '@/shared/lib/modeColor';
import { addDays, dayLabel, formatDayShort, formatLong, nextMonthEnd, formatMonthYear } from '@/shared/lib/workday';

import { deleteHoliday, saveHoliday, saveSetup, setRoleAssignment } from '../model/actions';
import type { SetupInput } from '../model/actions';
import { CLOSE_DAYS, dueDate } from '../model/calendar';
import { isController, rolesOf, shortName } from '../model/people';
import type { Holiday } from '../model/types';
import { useClosure } from '../state/useClosure';
import { ManualDatesPanel } from './ManualDatesPanel';
import { PublishPanel } from './PublishPanel';
import { RemindersPanel } from './RemindersPanel';
import { usePublishedChange } from './usePublishedChange';
import { HolidayDialog } from './HolidayDialog';
import { MonthCalendar } from './MonthCalendar';
import type { DayKind } from './MonthCalendar';
import { Panel } from './Panel';
import { Screen } from './Screen';
import { StartNextDialog } from './StartNextDialog';
import { TONE_SX } from './tones';
import { useRun } from './useRun';

/** Screen 5: the inputs every due date is worked out from, the calendar they produce, holidays and owners. */
export function SetupScreen() {
  const navigate = useNavigate();
  const { state, period, allViews: views, user, asOf, locked, simulate } = useClosure();
  const run = useRun();
  const guard = usePublishedChange();
  const [company, setCompany] = useState(state.company.name);
  const [monthEnd, setMonthEnd] = useState(period.monthEnd);
  const [asOfInput, setAsOf] = useState(period.asOf ?? '');
  const [threshold, setThreshold] = useState(state.company.materialityThreshold.toFixed(2));
  const [owner, setOwner] = useState(period.ownerId);
  const [quarter, setQuarter] = useState(period.isQuarterEnd);
  const [year, setYear] = useState(period.isYearEnd);
  const [holiday, setHoliday] = useState<Holiday | null | 'new'>(null);
  const [starting, setStarting] = useState(false);
  const [forPeriod, setForPeriod] = useState(period.id);
  if (forPeriod !== period.id) {
    setForPeriod(period.id);
    setMonthEnd(period.monthEnd);
    setAsOf(period.asOf ?? '');
    setOwner(period.ownerId);
    setQuarter(period.isQuarterEnd);
    setYear(period.isYearEnd);
  }
  const admin = isController(user) && !locked;
  const validMonthEnd = /^\d{4}-\d{2}-\d{2}$/.test(monthEnd) ? monthEnd : period.monthEnd;
  const H = state.holidays;
  const t = Number(threshold);
  const dirty =
    company !== state.company.name ||
    monthEnd !== period.monthEnd ||
    (asOfInput || null) !== period.asOf ||
    t !== state.company.materialityThreshold ||
    owner !== period.ownerId ||
    quarter !== period.isQuarterEnd ||
    year !== period.isYearEnd;
  const controllers = state.users.filter((u) => u.role === 'Controller' && u.active);
  const people = state.users.filter((u) => u.active && u.role !== 'Viewer');

  const marks = new Map<string, { kind: DayKind; day?: number }>();
  for (const h of H) marks.set(h.date, { kind: 'holiday' });
  marks.set(validMonthEnd, { kind: 'me', day: 0 });
  for (const d of CLOSE_DAYS) {
    const date = dueDate(validMonthEnd, d, H);
    marks.set(date, { kind: d < 0 ? 'pre' : date === asOf ? 'today' : 'close', day: d });
  }
  const nextMonth = addDays(validMonthEnd, 1);

  return (
    <Screen
      eyebrow="Set the month once: every due date is worked out from it"
      title="Close calendar & setup"
      actions={
        <>
          <Tag variant={period.status === 'draft' ? 'warning' : period.status === 'locked' ? 'secondary' : 'success'} label={`${formatMonthYear(period.monthEnd)} · ${period.status === 'draft' ? 'Draft' : period.status === 'locked' ? 'Locked' : 'Published'}`} />
          <Button
            variant="secondary"
            appearance="outline"
            disabled={!admin || !dirty || !Number.isFinite(t)}
            onClick={() => {
              const input: SetupInput = { companyName: company.trim(), monthEnd, asOf: asOfInput || null, threshold: t, ownerId: owner, isQuarterEnd: quarter, isYearEnd: year };
              guard.request(simulate(saveSetup, { ...input, reason: 'preview' }), (reason) => run('Setup saved. Every due date is recalculated.', saveSetup, { ...input, reason }));
            }}
          >
            Save changes
          </Button>
          <Button disabled={!isController(user)} onClick={() => setStarting(true)}>
            {`Start ${formatMonthYear(nextMonthEnd(period.monthEnd))} close`}
          </Button>
        </>
      }
    >
      {!isController(user) && <Alert severity="info">Only the Controller can change the setup. You can read it.</Alert>}
      {(period.status !== 'draft' || isController(user)) && <PublishPanel />}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Stack sx={{ gap: 2 }}>
            <Panel title="Close inputs">
              <Stack sx={{ gap: 2 }}>
                <TextField label="Company / entity" value={company} onChange={(e) => setCompany(e.target.value)} disabled={!admin} fullWidth />
                <TextField label="Month-end date" type="date" value={monthEnd} onChange={(e) => setMonthEnd(e.target.value)} disabled={!admin} fullWidth />
                <TextField label="Status as-of date (optional)" type="date" value={asOfInput} onChange={(e) => setAsOf(e.target.value)} disabled={!admin} helperText="Blank = flag overdue items against today" fullWidth />
                <TextField label="Materiality threshold for “Reconciled” ($)" value={threshold} onChange={(e) => setThreshold(e.target.value)} disabled={!admin} fullWidth {...(Number.isFinite(t) && t >= 0 ? {} : { status: 'error' as const, helperText: 'Enter an amount, e.g. 1.00' })} />
                <Select label="Close owner (Controller)" value={owner} onChange={(e) => setOwner(String(e.target.value))} disabled={!admin} fullWidth>
                  {controllers.map((u) => (
                    <MenuItem key={u.id} value={u.id}>
                      {shortName(state.users, u.id)}
                    </MenuItem>
                  ))}
                </Select>
                <Stack direction="row" sx={{ gap: 2 }}>
                  <Checkbox label="Quarter-end close" checked={quarter} disabled={!admin} onChange={(e) => setQuarter(e.target.checked)} />
                  <Checkbox label="Year-end close" checked={year} disabled={!admin} onChange={(e) => setYear(e.target.checked)} />
                </Stack>
                <Grid container spacing={1.5}>
                  <Grid size={6}>
                    <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: modeColor(surface.layers.card2) }}>
                      <Typography variant="body2" color="text.secondary">
                        Close Day 1 (D+1)
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 600 }}>
                        {formatLong(dueDate(validMonthEnd, 1, H))}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Calculated
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid size={6}>
                    <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: modeColor(surface.layers.card2) }}>
                      <Typography variant="body2" color="text.secondary">
                        Target close (D+5)
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 600 }}>
                        {formatLong(dueDate(validMonthEnd, 5, H))}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Calculated
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>
                {dirty && <Alert severity="info">Unsaved changes: the calendar shows them; Save changes applies them to every due date.</Alert>}
              </Stack>
            </Panel>
            <Card component="section">
              <CardHeader
                title="Company holidays"
                action={
                  <Button size="sm" variant="secondary" appearance="outline" disabled={!admin} onClick={() => setHoliday('new')}>
                    + Add
                  </Button>
                }
              />
              <TableContainer>
                <Table size="sm">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Holiday</TableCell>
                      <TableCell align="right" />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {H.map((h) => (
                      <TableRow key={h.date}>
                        <TableCell>{formatLong(h.date)}</TableCell>
                        <TableCell>{h.name}</TableCell>
                        <TableCell align="right">
                          <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Edit ${h.name}`} disabled={!admin} onClick={() => setHoliday(h)}>
                            <PencilSimpleIcon />
                          </IconButton>
                          <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Delete ${h.name}`} disabled={!admin} onClick={() => guard.request(simulate(deleteHoliday, h.date, 'preview'), (reason) => run(`${h.name} deleted. Due dates recalculated.`, deleteHoliday, h.date, reason))}>
                            <TrashIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
            <ManualDatesPanel />
            {isController(user) && <RemindersPanel />}
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Stack sx={{ gap: 2 }}>
            <Panel title="Close window" subheader="Pre-close (green) · month-end (dark) · close days (blue, today solid) · holidays (red)">
              <Grid container spacing={3}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <MonthCalendar month={validMonthEnd} marks={marks} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <MonthCalendar month={nextMonth} marks={marks} />
                </Grid>
              </Grid>
            </Panel>
            <Panel title="Due dates by close day" flush>
              <TableContainer>
                <Table size="sm">
                  <TableHead>
                    <TableRow>
                      <TableCell>Close day</TableCell>
                      <TableCell>Date</TableCell>
                      <TableCell align="right">Tasks</TableCell>
                      <TableCell align="right">Steps</TableCell>
                      <TableCell>Phases due</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {CLOSE_DAYS.map((d) => {
                      const due = views.filter((v) => v.task.closeDay === d);
                      const phases = [...new Set(due.map((v) => v.task.phase))].map((n) => state.phases.find((p) => p.number === n)).filter((p) => p !== undefined);
                      return (
                        <TableRow key={d}>
                          <TableCell sx={{ fontWeight: 600 }}>{dayLabel(d)}</TableCell>
                          <TableCell>{formatDayShort(dueDate(validMonthEnd, d, H))}</TableCell>
                          <TableCell align="right">{due.length}</TableCell>
                          <TableCell align="right">{due.reduce((n, v) => n + v.total, 0)}</TableCell>
                          <TableCell sx={{ whiteSpace: 'normal' }}>{phases.length ? phases.map((p) => `${p.number}. ${p.name}`).join(', ') : '—'}</TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>Total</TableCell>
                      <TableCell />
                      <TableCell align="right" sx={{ fontWeight: 600 }}>{views.length}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>{views.reduce((n, v) => n + v.total, 0)}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </Panel>
          </Stack>
        </Grid>
      </Grid>

      <Card component="section">
        <CardHeader
          title="Team & owners"
          subheader="Each owner role maps to a person and a backup. Open tasks in this period move with a change."
          action={
            isController(user) ? (
              <Button size="sm" variant="secondary" appearance="outline" onClick={() => void navigate(paths.template)}>
                Edit checklist template
              </Button>
            ) : undefined
          }
        />
        <TableContainer>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableCell>Owner role</TableCell>
                <TableCell>Primary</TableCell>
                <TableCell>Backup</TableCell>
                <TableCell align="right">Tasks this period</TableCell>
                <TableCell>Calendar</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {state.roles.map((r) => (
                <TableRow key={r.role}>
                  <TableCell sx={{ fontWeight: 600 }}>{r.role}</TableCell>
                  <TableCell>
                    <Select value={r.primaryId} disabled={!admin} onChange={(e) => {
                        const id = String(e.target.value);
                        guard.request(simulate(setRoleAssignment, r.role, id, r.backupId, 'preview'), (reason) => run(`${r.role} now ${shortName(state.users, id)}.`, setRoleAssignment, r.role, id, r.backupId, reason));
                      }} sx={{ minWidth: 220 }} aria-label={`${r.role} primary`}>
                      {people.map((u) => (
                        <MenuItem key={u.id} value={u.id}>{`${u.name} · ${u.title}`}</MenuItem>
                      ))}
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Select value={r.backupId} disabled={!admin} onChange={(e) => {
                        const id = String(e.target.value);
                        guard.request(simulate(setRoleAssignment, r.role, r.primaryId, id, 'preview'), (reason) => run(`${r.role} backup now ${shortName(state.users, id)}.`, setRoleAssignment, r.role, r.primaryId, id, reason));
                      }} sx={{ minWidth: 220 }} aria-label={`${r.role} backup`}>
                      {people.map((u) => (
                        <MenuItem key={u.id} value={u.id}>{`${u.name} · ${u.title}`}</MenuItem>
                      ))}
                    </Select>
                  </TableCell>
                  <TableCell align="right">{views.filter((v) => rolesOf(v.task.owner).includes(r.role)).length}</TableCell>
                  <TableCell>
                    {period.status === 'draft' || !views.some((v) => v.task.ownerId === r.primaryId) ? (
                      '—'
                    ) : period.acknowledgements.some((a) => a.userId === r.primaryId) ? (
                      <Box component="span" sx={TONE_SX.success}>
                        Confirmed
                      </Box>
                    ) : (
                      <Box component="span" sx={TONE_SX.warning}>
                        Not confirmed
                      </Box>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      {holiday !== null && (
        <HolidayDialog
          holiday={holiday === 'new' ? null : holiday}
          onClose={() => setHoliday(null)}
          onSave={(h) => {
            const replacing = holiday === 'new' ? undefined : holiday.date;
            guard.request(simulate(saveHoliday, h, replacing, 'preview'), (reason) => {
              const done = run(`${h.name.trim()} saved.`, saveHoliday, h, replacing, reason);
              if (done) setHoliday(null);
              return done;
            });
          }}
        />
      )}
      {guard.dialog}
      {starting && <StartNextDialog open={starting} onClose={() => setStarting(false)} />}
    </Screen>
  );
}
