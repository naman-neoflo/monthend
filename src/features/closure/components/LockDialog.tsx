import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@neofloai/atoms';

import { formatMonthYear } from '@/shared/lib/workday';

import { demoFinishClose, lockPeriod } from '../model/actions';
import { lockReadiness } from '../model/readiness';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

/** Lock the period: shows what still blocks it, with a logged demo shortcut to finish the close. */
export function LockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, period } = useClosure();
  const run = useRun();
  const r = lockReadiness(state, period);
  const name = formatMonthYear(period.monthEnd);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle="A locked period is read-only. The Controller can unlock it with a reason, which is logged.">{`Lock ${name}`}</DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {r.ready ? (
            <Alert severity="success" title="Ready to lock">
              {`All ${r.stepsTotal} steps are Complete or N/A, all ${r.accountsTotal} accounts are reconciled and the CFO has signed task 6.6.`}
            </Alert>
          ) : (
            <Alert severity="warning" title="Not ready to lock">
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {r.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </Box>
            </Alert>
          )}
          {!r.ready && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                Prototype only: complete every open step and reconciliation in one go, signed by the people they are assigned to, so lock and the next close can be shown. The shortcut is written to the audit log.
              </Typography>
              <Button size="sm" variant="secondary" appearance="outline" sx={{ mt: 1 }} onClick={() => run('Close finished by the demo shortcut.', demoFinishClose)}>
                Demo: finish the close
              </Button>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!r.ready}
          onClick={() => {
            if (run(`${name} locked.`, lockPeriod)) onClose();
          }}
        >
          {`Lock ${name}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
