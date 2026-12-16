import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@neofloai/atoms';
import { useState } from 'react';

import type { Holiday } from '../model/types';

/** Adds or edits a company holiday; every due date moves with it. The caller saves it. */
export function HolidayDialog({ holiday, onClose, onSave }: { holiday: Holiday | null; onClose: () => void; onSave: (holiday: Holiday) => void }) {
  const [date, setDate] = useState(holiday?.date ?? '');
  const [name, setName] = useState(holiday?.name ?? '');
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle onClose={onClose} subtitle="Due dates skip it at once.">
        {holiday ? 'Edit holiday' : 'Add holiday'}
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} fullWidth />
          <TextField label="Holiday" value={name} onChange={(e) => setName(e.target.value)} fullWidth placeholder="e.g. Presidents' Day" />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!date || !name.trim()}
          onClick={() => onSave({ date, name })}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
