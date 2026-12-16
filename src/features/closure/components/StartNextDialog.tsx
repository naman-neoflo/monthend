import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@neofloai/atoms';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';
import { formatLong, formatMonthYear, nextMonthEnd } from '@/shared/lib/workday';

import { startNextClose } from '../model/actions';
import { dueDate, isQuarterEnd, isYearEnd } from '../model/calendar';
import { inScope } from '../model/period';
import { lockReadiness } from '../model/readiness';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

/** Start next close: only from a locked period, into the next month with everything reset. */
export function StartNextDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { state, period } = useClosure();
  const run = useRun();
  const monthEnd = nextMonthEnd(period.monthEnd);
  const exists = state.periods.some((p) => p.monthEnd === monthEnd);
  const r = lockReadiness(state, period);
  const flags = { isQuarterEnd: isQuarterEnd(monthEnd), isYearEnd: isYearEnd(monthEnd) };
  const tasks = state.taskTemplates.filter((t) => inScope(t.scope, flags));
  const steps = state.stepTemplates.filter((s) => tasks.some((t) => t.ref === s.taskRef) && inScope(s.scope, flags));
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle="Copies the checklist template and account list, resets every status and recalculates every due date.">
        {`Start ${formatMonthYear(monthEnd)} close`}
      </DialogTitle>
      <DialogContent>
        {exists ? (
          <Alert severity="info">{`${formatMonthYear(monthEnd)} has already been started. Switch to it from the period card.`}</Alert>
        ) : period.status !== 'locked' ? (
          <Alert severity="warning" title={`Lock ${formatMonthYear(period.monthEnd)} first`}>
            {`The previous period stays archived read-only, so it must be locked before the next close starts. Still open: ${r.blockers.join('; ')}.`}
          </Alert>
        ) : (
          <Typography variant="body2">
            {`${tasks.length} tasks and ${steps.length} steps${flags.isQuarterEnd ? '' : ' (quarter-end task 7.4 left out)'}, ${state.accounts.length} accounts with opening GL from ${formatMonthYear(period.monthEnd)}. Month-end ${formatLong(monthEnd)}; Close Day 1 ${formatLong(dueDate(monthEnd, 1, state.holidays))}; target ${formatLong(dueDate(monthEnd, 5, state.holidays))}. ${formatMonthYear(period.monthEnd)} stays available, read-only. The new close starts as a Draft: nobody else sees it and nothing is sent until you publish the calendar in Close calendar & setup.`}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        {!exists && period.status !== 'locked' ? (
          <Button
            onClick={() => {
              onClose();
              void navigate(paths.archive);
            }}
          >
            Go to lock readiness
          </Button>
        ) : (
          <Button
            disabled={exists}
            onClick={() => {
              if (run(`${formatMonthYear(monthEnd)} close started.`, startNextClose)) {
                onClose();
                void navigate(paths.setup);
              }
            }}
          >
            {`Start ${formatMonthYear(monthEnd)} close`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
