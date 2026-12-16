import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack } from '@neofloai/atoms';
import { useState } from 'react';

import { reassignTask } from '../model/actions';
import type { Task } from '../model/types';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

/** Changes a task's owner, backup and reviewer in the open period. */
export function ReassignDialog({ task, open, onClose }: { task: Task; open: boolean; onClose: () => void }) {
  const { state } = useClosure();
  const run = useRun();
  const [ownerId, setOwner] = useState(task.ownerId);
  const [backupId, setBackup] = useState(task.backupId);
  const [reviewerId, setReviewer] = useState(task.reviewerId);
  const people = state.users.filter((u) => u.active && u.role !== 'Viewer');
  const reviewers = state.users.filter((u) => u.active && (u.role === 'Controller' || u.role === 'Reviewer' || u.role === 'CFO'));
  const pick = (label: string, value: string, set: (v: string) => void, list: typeof people) => (
    <Select label={label} value={value} onChange={(e) => set(String(e.target.value))} fullWidth>
      {list.map((u) => (
        <MenuItem key={u.id} value={u.id}>{`${u.name} · ${u.title}`}</MenuItem>
      ))}
    </Select>
  );
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle="The change is logged and the new owner is notified.">{`Reassign ${task.ref}`}</DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {pick('Owner', ownerId, setOwner, people)}
          {pick('Backup', backupId, setBackup, people)}
          {pick('Reviewer', reviewerId, setReviewer, reviewers)}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (run(`${task.ref} reassigned.`, reassignTask, task.ref, ownerId, backupId, reviewerId)) onClose();
          }}
        >
          Reassign
        </Button>
      </DialogActions>
    </Dialog>
  );
}
