import { Button, Card, CardContent, CardHeader, Grid, Menu, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, Typography, useSnackbar } from '@neofloai/atoms';
import { CaretDownIcon, ClockIcon, PlayIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { runJob } from '../model/actions';
import { stamp } from '../model/calendar';
import type { JobId } from '../model/types';
import { useClose } from '../state/useClose';
import { ClockDialog } from './ClockDialog';
import { durationText, RUN_TAG } from './display';
import { PageIntro } from './PageIntro';
import { StatTile } from './StatTile';

const RUNNABLE: JobId[] = ['tb-pull', 'tb-refresh', 'checks', 'bank-feed', 'daily-summary', 'reminders', 'escalation'];

/**
 * Every automatic job and its result. In this prototype jobs run when the
 * demo clock passes their time, or on Run now.
 */
export function RunsScreen() {
  const { state, user, run } = useClose();
  const { success, error } = useSnackbar();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [clock, setClock] = useState(false);
  const runs = state.runs;
  const done = runs.filter((r) => r.result !== 'Scheduled');
  const canRun = user.role === 'Controller' || user.role === 'ERP / IT';
  const n = (r: string) => done.filter((x) => x.result === r).length;
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title="Runs"
        subtitle="Automatic jobs: TB pulls, validation, checks, feeds, reminders, escalations and summaries."
        actions={
          <>
            <Button variant="secondary" appearance="outline" startIcon={<ClockIcon />} onClick={() => setClock(true)}>
              Advance clock
            </Button>
            {canRun && (
              <Button startIcon={<PlayIcon />} endIcon={<CaretDownIcon />} onClick={(e) => setAnchor(e.currentTarget)}>
                Run now
              </Button>
            )}
          </>
        }
      />
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {RUNNABLE.map((j) => (
          <MenuItem
            key={j}
            onClick={() => {
              setAnchor(null);
              const r = run((s, u) => runJob(s, u, j));
              if (r.ok) success(r.info ?? 'Done.');
              else error(r.error);
            }}
          >
            {state.schedules.find((s) => s.job === j)?.label ?? j}
          </MenuItem>
        ))}
      </Menu>
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Runs this close" value={done.length} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Succeeded" value={n('Succeeded')} tone="success" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Held" value={n('Held')} tone={n('Held') ? 'warning' : 'default'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Failed" value={n('Failed')} tone={n('Failed') ? 'error' : 'default'} />
        </Grid>
      </Grid>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card>
            <TableContainer>
              <Table aria-label="Runs">
                <TableHead>
                  <TableRow>
                    <TableCell>Run</TableCell>
                    <TableCell>Job</TableCell>
                    <TableCell>Started</TableCell>
                    <TableCell>Duration</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell>Output</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell secondary>{r.id}</TableCell>
                      <TableCell sx={{ whiteSpace: 'normal' }}>{r.label}</TableCell>
                      <TableCell secondary>{stamp(r.startedAt)}</TableCell>
                      <TableCell secondary>{durationText(r.durationMs)}</TableCell>
                      <TableCell>
                        <Tag size="sm" variant={RUN_TAG[r.result]} label={r.result} />
                      </TableCell>
                      <TableCell secondary sx={{ whiteSpace: 'normal' }}>{r.output}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card>
            <CardHeader title="Next scheduled" />
            <CardContent>
              <Stack spacing={1.5}>
                {state.schedules.map((s) => (
                  <Stack key={s.job} spacing={0.25}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {s.label}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {s.when}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      <ClockDialog open={clock} onClose={() => setClock(false)} />
    </Stack>
  );
}
