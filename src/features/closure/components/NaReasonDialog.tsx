import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@neofloai/atoms';
import { useState } from 'react';

interface NaReasonDialogProps {
  stepRef: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

/** N/A needs a written reason before it is saved. */
export function NaReasonDialog({ stepRef, onClose, onConfirm }: NaReasonDialogProps) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={stepRef !== null} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle="N/A counts as done. The reason goes to the audit trail.">
        {`Mark ${stepRef ?? ''} as N/A`}
      </DialogTitle>
      <DialogContent>
        <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} fullWidth autoFocus placeholder="e.g. No new customers in December" />
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!reason.trim()}
          onClick={() => {
            onConfirm(reason.trim());
            setReason('');
          }}
        >
          Mark N/A
        </Button>
      </DialogActions>
    </Dialog>
  );
}
