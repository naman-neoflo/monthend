import { Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack, TextField } from '@neofloai/atoms';
import { useState } from 'react';

import { dayLabel } from '@/shared/lib/workday';

import { saveTaskTemplate } from '../model/actions';
import type { TaskInput } from '../model/actions';
import type { Scope, TaskTemplate } from '../model/types';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

const DAYS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SCOPES: { value: Scope; label: string }[] = [
  { value: 'always', label: 'Every month' },
  { value: 'quarter', label: 'Quarter-end and year-end' },
  { value: 'year', label: 'Year-end only' },
];

interface TaskTemplateDialogProps {
  open: boolean;
  onClose: () => void;
  /** Editing this template task; adding a new one when absent. */
  task?: TaskTemplate | undefined;
  defaultPhase?: number | undefined;
}

/** Adds or edits a checklist task in the template, optionally in the open period too. */
export function TaskTemplateDialog({ open, onClose, task, defaultPhase = 1 }: TaskTemplateDialogProps) {
  const { state, locked } = useClosure();
  const run = useRun();
  const blank: TaskInput = { phase: defaultPhase, area: '', name: '', gaap: '', owner: '', closeDay: 1, scope: 'always' };
  const [form, setForm] = useState<TaskInput>(task ? { phase: task.phase, area: task.area, name: task.name, gaap: task.gaap, owner: task.owner, closeDay: task.closeDay, scope: task.scope } : blank);
  const [apply, setApply] = useState(!locked);
  const areas = [...new Set(state.taskTemplates.map((t) => t.area))].toSorted();
  const owners = [...new Set([...state.taskTemplates.map((t) => t.owner), ...state.roles.map((r) => r.role)])].toSorted();
  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle={task ? `Template task ${task.ref}` : 'Gets the next reference in its phase and one starter step.'}>
        {task ? 'Edit task' : 'Add task'}
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          <TextField label="Task name" value={form.name} onChange={(e) => set('name', e.target.value)} fullWidth autoFocus />
          <Stack direction="row" sx={{ gap: 2 }}>
            <Select label="Phase" value={form.phase} disabled={Boolean(task)} onChange={(e) => set('phase', Number(e.target.value))} fullWidth>
              {state.phases.map((p) => (
                <MenuItem key={p.number} value={p.number}>{`${p.number}. ${p.name}`}</MenuItem>
              ))}
            </Select>
            <Select label="Close day" value={form.closeDay} onChange={(e) => set('closeDay', Number(e.target.value))} sx={{ minWidth: 120 }}>
              {DAYS.map((d) => (
                <MenuItem key={d} value={d}>
                  {dayLabel(d)}
                </MenuItem>
              ))}
            </Select>
          </Stack>
          <Stack direction="row" sx={{ gap: 2 }}>
            <Select label="Area" value={form.area} onChange={(e) => set('area', String(e.target.value))} fullWidth>
              {areas.map((a) => (
                <MenuItem key={a} value={a}>
                  {a}
                </MenuItem>
              ))}
            </Select>
            <TextField label="US GAAP / reference" value={form.gaap} onChange={(e) => set('gaap', e.target.value)} fullWidth placeholder="e.g. ASC 606" />
          </Stack>
          <Stack direction="row" sx={{ gap: 2 }}>
            <Select label="Owner role" value={form.owner} onChange={(e) => set('owner', String(e.target.value))} fullWidth>
              {owners.map((o) => (
                <MenuItem key={o} value={o}>
                  {o}
                </MenuItem>
              ))}
            </Select>
            <Select
              label="Applies"
              value={form.scope}
              onChange={(e) => {
                const next = SCOPES.find((x) => x.value === e.target.value);
                if (next) set('scope', next.value);
              }}
              fullWidth
            >
              {SCOPES.map((x) => (
                <MenuItem key={x.value} value={x.value}>
                  {x.label}
                </MenuItem>
              ))}
            </Select>
          </Stack>
          <Checkbox label="Also apply to the open period" checked={apply} disabled={locked} onChange={(e) => setApply(e.target.checked)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (run(task ? `${task.ref} saved to the template.` : `${form.name} added to the template.`, saveTaskTemplate, form, apply, task?.ref)) {
              if (!task) setForm(blank);
              onClose();
            }
          }}
        >
          {task ? 'Save' : 'Add task'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
