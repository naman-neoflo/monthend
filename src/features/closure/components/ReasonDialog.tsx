import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@neofloai/atoms';
import { useState } from 'react';
import type { ReactNode } from 'react';

interface ReasonDialogProps {
  title: string;
  subtitle?: string | undefined;
  confirmLabel: string;
  reasonLabel?: string | undefined;
  placeholder?: string | undefined;
  /** Asks for a date too, starting here. */
  date?: string | undefined;
  /** Shown above the fields. */
  children?: ReactNode;
  /** Offers to clear the date (for a manual due date). */
  onClear?: ((reason: string) => void) | undefined;
  onClose: () => void;
  onConfirm: (reason: string, date: string) => void;
}

/** Any change that needs a written reason: Start anyway, a manual date, returning a task. */
export function ReasonDialog({ title, subtitle, confirmLabel, reasonLabel = 'Reason', placeholder, date, children, onClear, onClose, onConfirm }: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [day, setDay] = useState(date ?? '');
  const needsDate = date !== undefined;
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle={subtitle}>
        {title}
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {children}
          {needsDate && <TextField label="Due date" type="date" value={day} onChange={(e) => setDay(e.target.value)} fullWidth />}
          <TextField label={reasonLabel} value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} fullWidth autoFocus placeholder={placeholder} />
        </Stack>
      </DialogContent>
      <DialogActions>
        {onClear && (
          <Button variant="secondary" appearance="outline" disabled={!reason.trim()} onClick={() => onClear(reason.trim())}>
            Clear manual date
          </Button>
        )}
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!reason.trim() || (needsDate && !day)} onClick={() => onConfirm(reason.trim(), day)}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
