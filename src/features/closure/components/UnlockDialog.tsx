import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@neofloai/atoms';
import { useState } from 'react';

import { formatMonthYear } from '@/shared/lib/workday';

import { unlockPeriod } from '../model/actions';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

/** Reopens a locked period. The reason is required and logged. */
export function UnlockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { period } = useClosure();
  const run = useRun();
  const [reason, setReason] = useState('');
  const name = formatMonthYear(period.monthEnd);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle="Unlocking is logged with your reason.">{`Unlock ${name}`}</DialogTitle>
      <DialogContent>
        <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Late vendor invoice to accrue" multiline minRows={2} fullWidth autoFocus />
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="error"
          disabled={!reason.trim()}
          onClick={() => {
            if (run(`${name} unlocked.`, unlockPeriod, reason)) onClose();
          }}
        >
          Unlock
        </Button>
      </DialogActions>
    </Dialog>
  );
}
