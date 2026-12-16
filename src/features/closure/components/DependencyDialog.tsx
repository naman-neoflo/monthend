import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack, TextField, Typography } from '@neofloai/atoms';
import { MagnifyingGlassIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { dayLabel } from '@/shared/lib/workday';

import { DONE_RULE_LABEL, findLoop } from '../model/handoff';
import type { DoneRule, TaskTemplate } from '../model/types';
import { setTaskDependencies } from '../model/workflow';
import type { WaitInput } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

const RULES: DoneRule[] = ['complete', 'reviewed'];

/** "Waits for": the tasks a template task waits for, with a loop check and a due-date warning. */
export function DependencyDialog({ task, applyToOpen, onClose }: { task: TaskTemplate; applyToOpen: boolean; onClose: () => void }) {
  const { state, locked } = useClosure();
  const run = useRun();
  const [q, setQ] = useState('');
  const [apply, setApply] = useState(applyToOpen && !locked);
  const [waits, setWaits] = useState<WaitInput[]>(() => state.dependencies.filter((d) => d.taskRef === task.ref).map((d) => ({ predecessorRef: d.predecessorRef, doneRule: d.doneRule })));
  const chosen = new Set(waits.map((w) => w.predecessorRef));
  const term = q.trim().toLowerCase();
  const others = state.taskTemplates.filter((t) => t.ref !== task.ref && (!term || `${t.ref} ${t.name}`.toLowerCase().includes(term)));
  const byRef = new Map(state.taskTemplates.map((t) => [t.ref, t]));
  const loop = findLoop(state.dependencies, task.ref, [...chosen]);
  const later = waits.flatMap((w) => {
    const p = byRef.get(w.predecessorRef);
    return p && p.closeDay > task.closeDay ? [p] : [];
  });
  const toggle = (ref: string, on: boolean) => setWaits((ws) => (on ? [...ws, { predecessorRef: ref, doneRule: 'complete' }] : ws.filter((w) => w.predecessorRef !== ref)));

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle onClose={onClose} subtitle={`${task.ref} can start when every task it waits for is done. ${dayLabel(task.closeDay)}.`}>
        {`${task.ref} ${task.name} waits for`}
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {loop && <Alert severity="error" title="That makes a loop">{`${loop.join(' waits for ')}. Saving is refused until one of these is removed.`}</Alert>}
          {later.length > 0 && (
            <Alert severity="warning">{`${task.ref} is due ${dayLabel(task.closeDay)}, before ${later.map((p) => `${p.ref} (${dayLabel(p.closeDay)})`).join(', ')} which it waits for.`}</Alert>
          )}
          {waits.length > 0 && (
            <Stack sx={{ gap: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{`Waits for ${waits.length}`}</Typography>
              {waits.map((w) => (
                <Stack key={w.predecessorRef} direction="row" sx={{ gap: 2, alignItems: 'center' }}>
                  <Typography variant="body2" sx={{ flex: 1 }}>{`${w.predecessorRef} ${byRef.get(w.predecessorRef)?.name ?? ''}`}</Typography>
                  <Select
                    value={w.doneRule}
                    aria-label={`When ${w.predecessorRef} counts as done`}
                    onChange={(e) => {
                      const rule = RULES.find((r) => r === e.target.value);
                      if (rule) setWaits((ws) => ws.map((x) => (x.predecessorRef === w.predecessorRef ? { ...x, doneRule: rule } : x)));
                    }}
                    sx={{ minWidth: 220 }}
                  >
                    {RULES.map((r) => (
                      <MenuItem key={r} value={r}>
                        {`Done when ${DONE_RULE_LABEL[r].toLowerCase()}`}
                      </MenuItem>
                    ))}
                  </Select>
                  <Button size="sm" variant="secondary" appearance="text" onClick={() => toggle(w.predecessorRef, false)}>
                    Remove
                  </Button>
                </Stack>
              ))}
            </Stack>
          )}
          <TextField label="Find a task" value={q} onChange={(e) => setQ(e.target.value)} startAdornment={<MagnifyingGlassIcon />} fullWidth placeholder="Ref or name" />
          <Box sx={{ maxHeight: 280, overflowY: 'auto' }}>
            {others.map((t) => (
              <Box key={t.ref}>
                <Checkbox label={`${t.ref} ${t.name} · ${dayLabel(t.closeDay)}`} checked={chosen.has(t.ref)} onChange={(e) => toggle(t.ref, e.target.checked)} />
              </Box>
            ))}
          </Box>
          <Checkbox label="Also apply to the open period" checked={apply} disabled={locked} onChange={(e) => setApply(e.target.checked)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (run(`${task.ref} hand-offs saved.`, setTaskDependencies, task.ref, waits, apply)) onClose();
          }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
