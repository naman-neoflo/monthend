import { Button, Card, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Select, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { useState } from 'react';

import { requestChange, toggleRule } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { consolidated, nameOf } from '../model/close';
import type { TeamId, TemplateTask } from '../model/types';
import { useClose } from '../state/useClose';

function EditTemplateDialog({ task, onClose }: { task: TemplateTask; onClose: () => void }) {
  const { state, run } = useClose();
  const { success, error } = useSnackbar();
  const [title, setTitle] = useState(task.title);
  const [dueBd, setDueBd] = useState(String(task.dueBd));
  const [makerId, setMakerId] = useState(task.makerId);
  const [checkerId, setCheckerId] = useState(task.checkerId);
  const people = state.users.filter((u) => u.inClose);
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{`Edit ${task.id}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Template changes apply from next month and need approval (the Controller's, or the CFO's when the Controller asks).
          </Typography>
          <TextField label="Task" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select label="Due" value={dueBd} onChange={(e) => setDueBd(String(e.target.value))}>
            {[-3, -2, -1, 0, 1, 2, 3, 4, 5].map((d) => (
              <MenuItem key={d} value={String(d)}>
                {bdLabel(d)}
              </MenuItem>
            ))}
          </Select>
          <Select label="Maker" value={makerId} onChange={(e) => setMakerId(String(e.target.value))}>
            {people.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </Select>
          <Select label="Checker" value={checkerId} onChange={(e) => setCheckerId(String(e.target.value))}>
            {people.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </Select>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (makerId === checkerId) {
              error('Segregation of duties: maker and checker must differ.');
              return;
            }
            const parts = [title !== task.title && `title "${title}"`, Number(dueBd) !== task.dueBd && `due ${bdLabel(Number(dueBd))}`, makerId !== task.makerId && `maker ${nameOf(state, makerId)}`, checkerId !== task.checkerId && `checker ${nameOf(state, checkerId)}`].filter((x): x is string => typeof x === 'string');
            if (!parts.length) {
              onClose();
              return;
            }
            const r = run((s, u) => requestChange(s, u, { object: `Template ${task.id}`, change: `Edit ${task.title}`, oldValue: `${task.title}, ${bdLabel(task.dueBd)}, ${nameOf(state, task.makerId)} / ${nameOf(state, task.checkerId)}`, newValue: parts.join(', '), scope: 'Template going forward', apply: { kind: 'template-edit', templateId: task.id, patch: { title, dueBd: Number(dueBd), makerId, checkerId } } }));
            if (r.ok) {
              success(r.info ?? 'Sent for approval.');
              onClose();
            } else error(r.error);
          }}
        >
          Request change
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Accounting rules tab: the template, thresholds, rules and a new standard point. */
export function SettingsTemplate() {
  const { state, user, period, run } = useClose();
  const { success, error } = useSnackbar();
  const [team, setTeam] = useState<TeamId>('gl');
  const [editing, setEditing] = useState<TemplateTask | null>(null);
  const tasks = state.template.filter((t) => t.active);
  const points = tasks.reduce((n, t) => n + t.points.length, 0);
  const canChange = ['Controller', 'CFO', 'Senior accountant', 'ERP / IT'].includes(user.role);
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };
  const teamTasks = tasks.filter((t) => t.team === team);

  return (
    <Stack spacing={3}>
      <Card>
        <CardHeader title="Checklist template" subheader={`Version ${state.templateVersion.version} · approved by ${nameOf(state, state.templateVersion.approvedBy)} ${stamp(state.templateVersion.approvedAt)} · ${tasks.length} tasks · ${points} standard points`} />
        <CardContent>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              {state.teams.filter((t) => t.id !== 'intercompany' || consolidated(state, period)).map((t) => {
                const n = tasks.filter((x) => x.team === t.id).reduce((a, x) => a + x.points.length, 0);
                return (
                  <Button key={t.id} size="sm" variant={t.id === team ? 'primary' : 'secondary'} appearance={t.id === team ? 'contained' : 'outline'} onClick={() => setTeam(t.id)}>
                    {`${t.name} · ${n}`}
                  </Button>
                );
              })}
            </Stack>
            <TableContainer>
              <Table size="sm" aria-label="Template tasks">
                <TableHead>
                  <TableRow>
                    <TableCell>Id</TableCell>
                    <TableCell>Task</TableCell>
                    <TableCell>Account</TableCell>
                    <TableCell>Points</TableCell>
                    <TableCell>Due</TableCell>
                    <TableCell>Maker / checker</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {teamTasks.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell secondary>{t.id}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Typography variant="body2">{t.title}</Typography>
                          {t.keyControl && <Tag size="sm" variant="orange" label="Key control" />}
                          {t.applicability !== 'all' && <Tag size="sm" variant="secondary" label={t.applicability === 'public' ? 'Public only' : 'If applicable'} />}
                        </Stack>
                      </TableCell>
                      <TableCell secondary>{t.account}</TableCell>
                      <TableCell>{t.points.length}</TableCell>
                      <TableCell>{bdLabel(t.dueBd)}</TableCell>
                      <TableCell secondary>{`${nameOf(state, t.makerId)} / ${nameOf(state, t.checkerId)}`}</TableCell>
                      <TableCell>
                        {canChange && (
                          <Stack direction="row" spacing={0.5}>
                            <Button size="sm" variant="secondary" appearance="text" onClick={() => setEditing(t)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="secondary" appearance="text" onClick={() => act((s, u) => requestChange(s, u, { object: `Template ${t.id}`, change: `Remove ${t.title}`, oldValue: 'Active', newValue: 'Removed', scope: 'Template going forward', apply: { kind: 'template-remove', templateId: t.id } }), 'Sent for approval.')}>
                              Remove
                            </Button>
                          </Stack>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Checks on the trial balance" subheader="Rules that propose checklist points. Switching one off is logged." />
        <CardContent>
          <Grid container spacing={1.5}>
            {state.rules.filter((r) => r.id !== 'intercompany' || consolidated(state, period)).map((r) => (
              <Grid key={r.id} size={{ xs: 12, md: 6 }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                  <Switch aria-label={r.name} checked={r.enabled} disabled={user.role !== 'Controller'} onChange={() => act((s, u) => toggleRule(s, u, r.id), r.enabled ? 'Rule switched off.' : 'Rule switched on.')} />
                  <Stack>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {r.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{`${r.proposes} · ${r.team}`}</Typography>
                  </Stack>
                </Stack>
              </Grid>
            ))}
          </Grid>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Thresholds are system settings (flux above $250,000 and 10%, manual journals above $50,000, items aged over 60 days, contracts above $100,000, balances unchanged for 4 months, escalation after 1 and 2 business days); ERP / IT changes them on the Controller's written request and each change is logged. Each suggested point names the rule and value that created it. Not applicable: a maker can mark any point NA with a reason; the checker approves it before it counts as done. Key-control tasks cannot be removed from the template.
          </Typography>
        </CardContent>
      </Card>
      {editing && <EditTemplateDialog task={editing} onClose={() => setEditing(null)} />}
    </Stack>
  );
}
