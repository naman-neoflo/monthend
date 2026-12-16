import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@neofloai/atoms';
import { useState } from 'react';

import { formatShort } from '@/shared/lib/workday';

import type { ChangeSet } from '../model/events';
import { shortName } from '../model/people';
import { useClosure } from '../state/useClosure';

interface ChangePreviewDialogProps {
  changes: ChangeSet;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

/** Before a change to a published calendar is saved: who is affected, old → new, and why. */
export function ChangePreviewDialog({ changes, onClose, onConfirm }: ChangePreviewDialogProps) {
  const { state } = useClosure();
  const [reason, setReason] = useState('');
  const people = new Set([...changes.dates.map((d) => d.ownerId), ...changes.owners.flatMap((o) => [o.from, o.to])]);
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle onClose={onClose} subtitle={`The calendar is published. ${people.size} ${people.size === 1 ? 'person is' : 'people are'} told when you save; nobody else is.`}>
        Change a published calendar
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {changes.dates.length > 0 && (
            <TableContainer>
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableCell>Task</TableCell>
                    <TableCell>Owner</TableCell>
                    <TableCell>Due date</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {changes.dates.map((d) => (
                    <TableRow key={d.ref}>
                      <TableCell sx={{ whiteSpace: 'normal' }}>{`${d.ref} ${d.name}`}</TableCell>
                      <TableCell>{shortName(state.users, d.ownerId)}</TableCell>
                      <TableCell>{`${formatShort(d.from)} → ${formatShort(d.to)}`}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {changes.owners.length > 0 && (
            <Stack sx={{ gap: 0.5 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                New owners
              </Typography>
              {changes.owners.map((o) => (
                <Typography key={o.ref} variant="body2">{`${o.ref} ${o.name}: ${shortName(state.users, o.from)} → ${shortName(state.users, o.to)}`}</Typography>
              ))}
            </Stack>
          )}
          <Alert severity="info">Each person gets one notice in the app and by email: “Dates changed” for a moved date, “Task assigned” for a new owner.</Alert>
          <TextField label="Reason (sent to the people affected)" value={reason} onChange={(e) => setReason(e.target.value)} fullWidth autoFocus placeholder="e.g. Office closed on Feb 3" />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>
          Save and notify
        </Button>
      </DialogActions>
    </Dialog>
  );
}
