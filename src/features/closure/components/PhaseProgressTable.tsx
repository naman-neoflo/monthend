import { Box, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag } from '@neofloai/atoms';

import { formatShort } from '@/shared/lib/workday';

import { pctLabel, tally } from '../model/status';
import type { TaskView } from '../model/status';
import type { Phase } from '../model/types';

function Bar({ pct }: { pct: number }) {
  return (
    <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
      <Box sx={{ width: 80 }}>
        <LinearProgress variant="determinate" value={pct * 100} color={pct >= 1 ? 'success' : 'primary'} />
      </Box>
      <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>
        {pctLabel(pct)}
      </Box>
    </Stack>
  );
}

/** Progress by phase with a totals row; the totals are the sum of the rows. */
export function PhaseProgressTable({ phases, views }: { phases: readonly Phase[]; views: readonly TaskView[] }) {
  const total = tally(views);
  return (
    <TableContainer>
      <Table size="sm">
        <TableHead>
          <TableRow>
            <TableCell>Phase</TableCell>
            <TableCell>Timing</TableCell>
            <TableCell align="right">Steps</TableCell>
            <TableCell align="right">Done</TableCell>
            <TableCell align="right">In prog.</TableCell>
            <TableCell align="right">N/A</TableCell>
            <TableCell>% complete</TableCell>
            <TableCell align="right">Overdue</TableCell>
            <TableCell>Due</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {phases.map((ph) => {
            const t = tally(views.filter((v) => v.task.phase === ph.number));
            return (
              <TableRow key={ph.number}>
                <TableCell sx={{ fontWeight: 500 }}>{`${ph.number}. ${ph.name}`}</TableCell>
                <TableCell>{ph.timing}</TableCell>
                <TableCell align="right">{t.steps}</TableCell>
                <TableCell align="right">{t.complete}</TableCell>
                <TableCell align="right">{t.inProgress}</TableCell>
                <TableCell align="right">{t.na}</TableCell>
                <TableCell>
                  <Bar pct={t.pct} />
                </TableCell>
                <TableCell align="right">{t.overdue > 0 ? <Tag size="sm" variant="orange" label={t.overdue} /> : 0}</TableCell>
                <TableCell>{t.due ? formatShort(t.due) : '—'}</TableCell>
              </TableRow>
            );
          })}
          <TableRow>
            <TableCell sx={{ fontWeight: 600 }}>Total</TableCell>
            <TableCell />
            <TableCell align="right" sx={{ fontWeight: 600 }}>{total.steps}</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600 }}>{total.complete}</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600 }}>{total.inProgress}</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600 }}>{total.na}</TableCell>
            <TableCell sx={{ fontWeight: 600 }}>{pctLabel(total.pct)}</TableCell>
            <TableCell align="right" sx={{ fontWeight: 600 }}>{total.overdue}</TableCell>
            <TableCell sx={{ fontWeight: 600 }}>{total.due ? formatShort(total.due) : '—'}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
}
