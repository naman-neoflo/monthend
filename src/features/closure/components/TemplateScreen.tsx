import { Alert, Box, Button, Card, CardHeader, IconButton, Stack, Switch, Tag, Typography } from '@neofloai/atoms';
import { ArrowDownIcon, ArrowUpIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { dayLabel } from '@/shared/lib/workday';

import { moveStepTemplate, moveTaskTemplate, removeStepTemplate, removeTaskTemplate } from '../model/actions';
import { isController } from '../model/people';
import type { StepTemplate, TaskTemplate } from '../model/types';
import { useClosure } from '../state/useClosure';
import { DependencyDialog } from './DependencyDialog';
import { Screen } from './Screen';
import { StepTemplateDialog } from './StepTemplateDialog';
import { TaskTemplateDialog } from './TaskTemplateDialog';
import { useRun } from './useRun';

const SCOPE_LABEL = { always: '', quarter: 'Quarter-end', year: 'Year-end' } as const;

/** The checklist template every new close copies: phases, tasks and their steps. */
export function TemplateScreen() {
  const { state, user, locked } = useClosure();
  const run = useRun();
  const [apply, setApply] = useState(!locked);
  const [editing, setEditing] = useState<{ task?: TaskTemplate | undefined; phase: number } | null>(null);
  const [deps, setDeps] = useState<TaskTemplate | null>(null);
  const [stepEdit, setStepEdit] = useState<{ taskRef: string; step: StepTemplate | null } | null>(null);
  const admin = isController(user);
  const applyNow = apply && !locked;

  return (
    <Screen
      eyebrow={`${state.taskTemplates.length} tasks · ${state.stepTemplates.length} steps · copied into every new close`}
      title="Checklist template"
      actions={
        <Stack direction="row" sx={{ gap: 2, alignItems: 'center' }}>
          <Switch label="Also apply to the open period" checked={applyNow} disabled={!admin || locked} onChange={(e) => setApply(e.target.checked)} />
          <Button disabled={!admin} onClick={() => setEditing({ phase: 1 })}>
            + Add task
          </Button>
        </Stack>
      }
    >
      {!admin && <Alert severity="info">Only the Controller can edit the template. You can read it.</Alert>}
      {admin && (
        <Alert severity="info">
          {applyNow ? 'Changes go to the template and the open period. Steps already worked keep their status.' : 'Changes go to the template only and show from the next close.'}
        </Alert>
      )}
      {state.phases.map((ph) => {
        const tasks = state.taskTemplates.filter((t) => t.phase === ph.number).toSorted((a, b) => a.sortOrder - b.sortOrder);
        return (
          <Card key={ph.number} component="section">
            <CardHeader
              title={`${ph.number}. ${ph.name}`}
              subheader={`${ph.timing} · ${ph.focus}`}
              action={
                <Button size="sm" variant="secondary" appearance="outline" disabled={!admin} onClick={() => setEditing({ phase: ph.number })}>
                  + Task
                </Button>
              }
            />
            <Stack sx={{ px: 2, pb: 2, gap: 1.5 }}>
              {tasks.map((t, i) => {
                const steps = state.stepTemplates.filter((s) => s.taskRef === t.ref).toSorted((a, b) => a.sortOrder - b.sortOrder);
                const waits = state.dependencies.filter((d) => d.taskRef === t.ref).map((d) => `${d.predecessorRef}${d.doneRule === 'reviewed' ? ' (reviewed)' : ''}`);
                return (
                  <Box key={t.ref} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
                    <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography variant="body1" sx={{ fontWeight: 600, flex: 1, minWidth: 240 }}>{`${t.ref}  ${t.name}`}</Typography>
                      {SCOPE_LABEL[t.scope] && <Tag size="sm" variant="information" label={SCOPE_LABEL[t.scope]} />}
                      <Typography variant="body2" color="text.secondary">{`${t.area} · ${t.owner} · ${dayLabel(t.closeDay)}${t.gaap ? ` · ${t.gaap}` : ''}`}</Typography>
                      <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Move ${t.ref} up`} disabled={!admin || i === 0} onClick={() => run(null, moveTaskTemplate, t.ref, -1, applyNow)}>
                        <ArrowUpIcon />
                      </IconButton>
                      <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Move ${t.ref} down`} disabled={!admin || i === tasks.length - 1} onClick={() => run(null, moveTaskTemplate, t.ref, 1, applyNow)}>
                        <ArrowDownIcon />
                      </IconButton>
                      <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Edit ${t.ref}`} disabled={!admin} onClick={() => setEditing({ task: t, phase: t.phase })}>
                        <PencilSimpleIcon />
                      </IconButton>
                      <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Remove ${t.ref}`} disabled={!admin} onClick={() => run(`Task ${t.ref} removed.`, removeTaskTemplate, t.ref, applyNow)}>
                        <TrashIcon />
                      </IconButton>
                    </Stack>
                    <Stack direction="row" sx={{ mt: 0.5, gap: 1, alignItems: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        {`Waits for: ${waits.length === 0 ? 'nothing' : waits.length > 8 ? `${waits.length} tasks (${waits.slice(0, 6).join(', ')} …)` : waits.join(', ')}`}
                      </Typography>
                      <Button size="sm" variant="secondary" appearance="text" disabled={!admin} onClick={() => setDeps(t)}>
                        Edit
                      </Button>
                    </Stack>
                    <Stack component="ol" sx={{ m: 0, mt: 1, pl: 0, listStyle: 'none', gap: 0.5 }}>
                      {steps.map((s, j) => (
                        <Stack component="li" key={s.ref} direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                          <Typography variant="body2" color="text.secondary" sx={{ width: 56, flexShrink: 0 }}>
                            {s.ref}
                          </Typography>
                          <Typography variant="body2" sx={{ flex: 1 }}>
                            {s.text}
                            {SCOPE_LABEL[s.scope] ? ` (${SCOPE_LABEL[s.scope]})` : ''}
                          </Typography>
                          <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Move ${s.ref} up`} disabled={!admin || j === 0} onClick={() => run(null, moveStepTemplate, s.ref, -1, applyNow)}>
                            <ArrowUpIcon />
                          </IconButton>
                          <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Move ${s.ref} down`} disabled={!admin || j === steps.length - 1} onClick={() => run(null, moveStepTemplate, s.ref, 1, applyNow)}>
                            <ArrowDownIcon />
                          </IconButton>
                          <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Edit ${s.ref}`} disabled={!admin} onClick={() => setStepEdit({ taskRef: t.ref, step: s })}>
                            <PencilSimpleIcon />
                          </IconButton>
                          <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Remove ${s.ref}`} disabled={!admin || steps.length === 1} onClick={() => run(`Step ${s.ref} removed.`, removeStepTemplate, s.ref, applyNow)}>
                            <TrashIcon />
                          </IconButton>
                        </Stack>
                      ))}
                    </Stack>
                    <Button size="sm" variant="secondary" appearance="text" startIcon={<PlusIcon />} disabled={!admin} onClick={() => setStepEdit({ taskRef: t.ref, step: null })} sx={{ mt: 0.5 }}>
                      Add step
                    </Button>
                  </Box>
                );
              })}
            </Stack>
          </Card>
        );
      })}
      {editing && <TaskTemplateDialog open onClose={() => setEditing(null)} task={editing.task} defaultPhase={editing.phase} />}
      {deps && <DependencyDialog task={deps} applyToOpen={applyNow} onClose={() => setDeps(null)} />}
      {stepEdit && <StepTemplateDialog taskRef={stepEdit.taskRef} step={stepEdit.step} applyToOpen={applyNow} onClose={() => setStepEdit(null)} />}
    </Screen>
  );
}
