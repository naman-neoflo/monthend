import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack, TextField } from '@neofloai/atoms';
import { useState } from 'react';

import { setOutOfOffice } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

/** Out-of-office dates; open tasks due while away move to each task's backup. */
export function OutOfOfficeDialog({ userId, onClose }: { userId?: string | undefined; onClose: () => void }) {
  const { state, asOf, user } = useClosure();
  const run = useRun();
  const [who, setWho] = useState(userId ?? user?.id ?? '');
  const [from, setFrom] = useState(asOf);
  const [to, setTo] = useState(asOf);
  const people = state.users.filter((u) => u.active && u.role !== 'Viewer');
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle onClose={onClose} subtitle="Open tasks due while away move to each task's backup, who is told.">
        Out of office
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {!userId && (
            <Select label="Person" value={who} onChange={(e) => setWho(String(e.target.value))} fullWidth>
              {people.map((u) => (
                <MenuItem key={u.id} value={u.id}>{`${u.name} · ${u.title}`}</MenuItem>
              ))}
            </Select>
          )}
          <TextField label="First day away" type="date" value={from} onChange={(e) => setFrom(e.target.value)} fullWidth />
          <TextField label="Last day away" type="date" value={to} onChange={(e) => setTo(e.target.value)} fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!who || !from || !to}
          onClick={() => {
            if (run('Out of office saved.', setOutOfOffice, who, from, to)) onClose();
          }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
