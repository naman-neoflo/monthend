import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@neofloai/atoms';
import { useState } from 'react';

import { saveStepTemplate } from '../model/actions';
import type { StepTemplate } from '../model/types';
import { useRun } from './useRun';

interface StepTemplateDialogProps {
  taskRef: string;
  step: StepTemplate | null;
  applyToOpen: boolean;
  onClose: () => void;
}

/** Adds or rewords a step of a template task. */
export function StepTemplateDialog({ taskRef, step, applyToOpen, onClose }: StepTemplateDialogProps) {
  const run = useRun();
  const [text, setText] = useState(step?.text ?? '');
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle={step ? `Step ${step.ref}` : `Next step of task ${taskRef}`}>
        {step ? 'Edit step' : 'Add step'}
      </DialogTitle>
      <DialogContent>
        <TextField label="Step" value={text} onChange={(e) => setText(e.target.value)} multiline minRows={3} fullWidth autoFocus />
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!text.trim()}
          onClick={() => {
            if (run(step ? `Step ${step.ref} saved.` : 'Step added.', saveStepTemplate, taskRef, text.trim(), applyToOpen, step?.ref)) onClose();
          }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
