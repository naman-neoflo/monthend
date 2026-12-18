import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@neofloai/atoms';
import { useState } from 'react';

/**
 * Asks for the reason a rule requires: Not applicable, send back, reject,
 * reopen. The confirm button stays enabled so the rule's own message
 * shows when the reason is left empty.
 */
export function ReasonDialog({ open, title, help, label, confirm, onClose, onConfirm }: { open: boolean; title: string; help?: string; label: string; confirm: string; onClose: () => void; onConfirm: (reason: string) => boolean }) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {help && (
            <Typography variant="body2" color="text.secondary">
              {help}
            </Typography>
          )}
          <TextField label={label} value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={3} fullWidth autoFocus />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (onConfirm(reason)) {
              setReason('');
              onClose();
            }
          }}
        >
          {confirm}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
