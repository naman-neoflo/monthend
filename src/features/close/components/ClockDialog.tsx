import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, Switch, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { useState } from 'react';

import { advanceClock, setAiDown } from '../model/actions';
import { addMinutes, bdDate, bdLabel, stamp } from '../model/calendar';
import { holidays } from '../model/close';
import { useClose } from '../state/useClose';

/**
 * The demo clock. Scheduled jobs cannot run on a timer in a prototype, so
 * moving the clock runs whatever falls due on the way: reminders, the
 * daily summary, escalations and the BD+4 TB refresh.
 */
export function ClockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, period, user, run, reset } = useClose();
  const { success, error } = useSnackbar();
  const [custom, setCustom] = useState('');
  const h = holidays(state);
  const at = (bd: number, time: string) => `${bdDate(period.monthEnd, bd, h)}T${time}`;
  const jumps = [
    { label: 'One hour later', to: addMinutes(state.now, 60) },
    { label: `${bdLabel(3)} end of day, 5:00 PM`, to: at(3, '17:00') },
    { label: `${bdLabel(4)} morning, 8:30 AM`, to: at(4, '08:30') },
    { label: `${bdLabel(4)} 4:30 PM (after the TB refresh)`, to: at(4, '16:30') },
    { label: `${bdLabel(5)} morning, 9:00 AM`, to: at(5, '09:00') },
  ].filter((j) => j.to > state.now);

  const go = (to: string) => {
    const r = run((s, u) => advanceClock(s, u, to));
    if (r.ok) {
      success(r.info ?? 'Clock moved.');
      onClose();
    } else error(r.error);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Demo clock</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {`Now ${stamp(state.now)}. Moving forward runs the scheduled jobs that fall due: reminders and overdue alerts at 8 AM, the daily summary, the hourly escalation check and the TB refresh on BD+4 at 4 PM.`}
          </Typography>
          <Stack spacing={1}>
            {jumps.map((j) => (
              <Button key={j.label} variant="secondary" appearance="outline" onClick={() => go(j.to)} sx={{ justifyContent: 'flex-start' }}>
                {`${j.label} · ${stamp(j.to)}`}
              </Button>
            ))}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-end' }}>
            <TextField label="Or pick a time" type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} fullWidth />
            <Button disabled={!custom} onClick={() => go(custom)}>
              Move
            </Button>
          </Stack>
          <Divider />
          <Switch
            label="Simulate an AI time-out on the next checklist build"
            checked={state.aiDown}
            onChange={(e) => {
              run((s, u) => setAiDown(s, u, e.target.checked));
            }}
          />
          {state.aiDown && <Alert severity="warning">The next checklist build issues the standard template without suggestions, alerts the Controller and logs the failure in Runs (AT-10).</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        {user.role === 'Controller' && (
          <Button
            variant="secondary"
            appearance="text"
            onClick={() => {
              reset();
              success('Demo data reset to BD+3, 8:30 AM.');
              onClose();
            }}
          >
            Reset demo data
          </Button>
        )}
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
